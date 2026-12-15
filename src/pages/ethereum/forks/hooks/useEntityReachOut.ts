import { useMemo } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { dimNodeServiceList, dimValidatorServiceList, intBlockGraffitiReleaseServiceList } from '@/api/sdk.gen';
import type { DimNode, DimValidator, IntBlockGraffitiRelease } from '@/api/types.gen';
import type { ConsensusFork, ExecutionForks } from '@/hooks/useConfig/useConfig.types';
import { useNetwork } from '@/hooks/useNetwork';
import { useNow } from '@/hooks/useNow';
import { fetchAllPages } from '@/utils/api-pagination';
import { normalizeClientName } from '@/utils/ethereum';
import { useEntityStake } from '@/pages/ethereum/entities/hooks/useEntityStake';
import { FORK_METADATA, type ForkVersion } from '@/utils/beacon';
import {
  checkBlock,
  toReachOutGroups,
  type CheckedBlock,
  type ForkMinVersions,
  type ReachOutGroup,
} from '@/pages/ethereum/forks/utils/entity-readiness';

const DAY = 86400;
/** The recent window the "last 4h" column counts */
const RECENT_SECONDS = 4 * 3600;
/** The window moves in steps this long, so its queries are reused between steps */
const STEP_SECONDS = 600;
const PAGE_SIZE = 10_000;
/** Validator indices, and withdrawal addresses, per lookup, to keep its URL short */
const INDEX_CHUNK = 200;
const ADDRESS_CHUNK = 50;
const ACTIVE_STATUSES = 'active_ongoing,active_exiting,active_slashed';
const GWEI = 1e9;

export interface ReachOutRow extends ReachOutGroup {
  entity?: string;
  /** Withdrawal address an unlabeled group shares */
  withdrawalAddress?: string;
  /** Active validators the group holds, when known */
  validators?: number;
  firstIndex?: number;
  lastIndex?: number;
  /** Share of the network's active stake (0-1), when known */
  stakeShare?: number;
  /** Stake share times the share of its checked blocks below the minimum (0-1), when the stake is known */
  stakeAtRisk?: number;
}

export interface UseEntityReachOutResult {
  rows: ReachOutRow[];
  /** Slot time of the newest block read (unix seconds) */
  latestBlock?: number;
  /** Start and end of the 24-hour window (unix seconds) */
  from: number;
  to: number;
  /** Blocks in the window by what their graffiti shows against the minimums */
  split: Record<CheckedBlock['status'], number>;
  isLoading: boolean;
  /** The blocks failed to load, so there is no table */
  error: Error | null;
  /** Stake, ranges or withdrawal addresses failed to load, so those columns and the ranking are incomplete */
  lookupError: Error | null;
}

/**
 * The fork's minimum versions from the network config: consensus from the fork, execution from its execution fork.
 */
export function useForkMinVersions(fork: string): ForkMinVersions {
  const { currentNetwork } = useNetwork();
  return useMemo(() => {
    const consensus = (currentNetwork?.forks.consensus as Record<string, ConsensusFork | undefined> | undefined)?.[fork]
      ?.min_client_versions;
    const executionFork = FORK_METADATA[fork as ForkVersion]?.executionName as keyof ExecutionForks | undefined;
    const execution = executionFork ? currentNetwork?.forks.execution?.[executionFork]?.min_client_versions : undefined;
    const toMap = (versions: Record<string, unknown> | undefined): Map<string, string> =>
      new Map(
        Object.entries(versions ?? {}).flatMap(([client, version]) =>
          typeof version === 'string' ? [[normalizeClientName(client), version] as const] : []
        )
      );
    return { consensus: toMap(consensus), execution: toMap(execution) };
  }, [currentNetwork, fork]);
}

/** Splits a list into chunks of `size` */
function chunk<T>(items: T[], size: number): T[][] {
  return Array.from({ length: Math.ceil(items.length / size) }, (_, i) => items.slice(i * size, (i + 1) * size));
}

/**
 * Entities, and unlabeled proposers grouped by withdrawal address, that proposed a block in the 24 hours up to `end`
 * (unix seconds; now when omitted) with a consensus or execution client below the fork's minimum, with their
 * validators and stake, ranked by stake at risk.
 */
export function useEntityReachOut(minVersions: ForkMinVersions, end?: number): UseEntityReachOutResult {
  const { currentNetwork } = useNetwork();
  const network = currentNetwork?.name;
  const nowSeconds = Math.floor(useNow(60_000) / 1000 / STEP_SECONDS) * STEP_SECONDS;
  const to = end ?? nowSeconds;
  const from = to - DAY;
  const enabled = !!network && (minVersions.consensus.size > 0 || minVersions.execution.size > 0);

  const blocks = useQuery({
    queryKey: ['fork-reach-out', 'blocks', network, from, to],
    queryFn: ({ signal }) =>
      fetchAllPages<IntBlockGraffitiRelease>(
        intBlockGraffitiReleaseServiceList,
        { query: { slot_start_date_time_gte: from, slot_start_date_time_lt: to, page_size: PAGE_SIZE } },
        'int_block_graffiti_release',
        signal
      ),
    enabled,
    staleTime: STEP_SECONDS * 1000,
    placeholderData: keepPreviousData,
  });
  const checked = useMemo(
    () => (blocks.data ?? []).map(row => checkBlock(row, minVersions)),
    [blocks.data, minVersions]
  );

  const unlabeled = useMemo(
    () => [...new Set(checked.filter(block => !block.entity).map(block => block.proposerIndex))].sort((a, b) => a - b),
    [checked]
  );
  const proposers = useQuery({
    queryKey: ['fork-reach-out', 'proposers', network, unlabeled.join(',')],
    queryFn: async ({ signal }) => {
      const rows = await Promise.all(
        chunk(unlabeled, INDEX_CHUNK).map(indices =>
          fetchAllPages<DimValidator>(
            dimValidatorServiceList,
            { query: { validator_index_in_values: indices.join(','), page_size: PAGE_SIZE } },
            'dim_validator',
            signal
          )
        )
      );
      return new Map(rows.flat().map(row => [row.validator_index ?? -1, row]));
    },
    enabled: enabled && unlabeled.length > 0,
    staleTime: Infinity,
    placeholderData: keepPreviousData,
  });

  const groups = useMemo(() => {
    if (unlabeled.length > 0 && !proposers.data && !proposers.failureReason) return [];
    const groupOf = (block: CheckedBlock): string => {
      if (block.entity) return `entity:${block.entity}`;
      const address = proposers.data?.get(block.proposerIndex)?.withdrawal_address;
      return address ? `address:${address.toLowerCase()}` : `validator:${block.proposerIndex}`;
    };
    return toReachOutGroups(checked, groupOf, to - RECENT_SECONDS);
  }, [checked, unlabeled.length, proposers.data, proposers.failureReason, to]);

  const entityNames = groups.filter(group => group.key.startsWith('entity:')).map(group => group.key.slice(7));
  const addresses = groups.filter(group => group.key.startsWith('address:')).map(group => group.key.slice(8));

  const stake = useEntityStake('24h', enabled);
  const ranges = useQuery({
    queryKey: ['fork-reach-out', 'ranges', network, entityNames.join(',')],
    queryFn: async ({ signal }) => {
      const edge = async (entity: string, order: string): Promise<number | undefined> => {
        const rows = await dimNodeServiceList({
          query: { source_eq: entity, validator_index_gte: 0, order_by: order, page_size: 1 },
          signal,
          throwOnError: true,
        });
        return rows.data.dim_node?.[0]?.validator_index;
      };
      const entries = await Promise.all(
        entityNames.map(
          async entity =>
            [entity, await edge(entity, 'validator_index'), await edge(entity, 'validator_index DESC')] as const
        )
      );
      return new Map(entries.map(([entity, first, last]) => [entity, { first, last }]));
    },
    enabled: enabled && entityNames.length > 0,
    staleTime: Infinity,
    placeholderData: keepPreviousData,
  });
  // An address can also fund validators an entity label covers; those count under the entity, not here
  const addressValidators = useQuery({
    queryKey: ['fork-reach-out', 'addresses', network, addresses.join(',')],
    queryFn: async ({ signal }) => {
      const validators = (
        await Promise.all(
          chunk(addresses, ADDRESS_CHUNK).map(list =>
            fetchAllPages<DimValidator>(
              dimValidatorServiceList,
              {
                query: {
                  withdrawal_address_in_values: list.join(','),
                  status_in_values: ACTIVE_STATUSES,
                  validator_index_gte: 0,
                  page_size: PAGE_SIZE,
                },
              },
              'dim_validator',
              signal
            )
          )
        )
      ).flat();
      const labelled = await Promise.all(
        chunk(
          validators.map(validator => validator.validator_index ?? -1),
          INDEX_CHUNK
        ).map(indices =>
          fetchAllPages<DimNode>(
            dimNodeServiceList,
            { query: { validator_index_in_values: indices.join(','), page_size: PAGE_SIZE } },
            'dim_node',
            signal
          )
        )
      );
      const labelledIndices = new Set(labelled.flat().flatMap(node => (node.source ? [node.validator_index] : [])));
      return validators.filter(validator => !labelledIndices.has(validator.validator_index));
    },
    enabled: enabled && addresses.length > 0,
    staleTime: Infinity,
    placeholderData: keepPreviousData,
  });

  const rows = useMemo(() => {
    const total = stake.totalStakeEth;
    const share = (eth: number | undefined): number | undefined =>
      eth !== undefined && total > 0 ? eth / total : undefined;
    const byAddress = new Map<string, DimValidator[]>();
    for (const validator of addressValidators.data ?? []) {
      const address = validator.withdrawal_address?.toLowerCase() ?? '';
      byAddress.set(address, [...(byAddress.get(address) ?? []), validator]);
    }
    const summarise = (validators: DimValidator[]): Partial<ReachOutRow> => {
      if (validators.length === 0) return {};
      const indices = validators.map(validator => validator.validator_index ?? 0);
      return {
        validators: validators.length,
        firstIndex: Math.min(...indices),
        lastIndex: Math.max(...indices),
        stakeShare: share(validators.reduce((sum, v) => sum + (v.effective_balance ?? 0), 0) / GWEI),
      };
    };
    return groups
      .map((group): ReachOutRow => {
        let details: Partial<ReachOutRow>;
        if (group.key.startsWith('entity:')) {
          const entity = group.key.slice(7);
          const entityStake = stake.entities.find(row => row.entity === entity);
          const range = ranges.data?.get(entity);
          details = {
            entity,
            validators: entityStake?.validators,
            firstIndex: range?.first,
            lastIndex: range?.last,
            stakeShare: share(entityStake?.stakeEth),
          };
        } else if (group.key.startsWith('address:')) {
          const address = group.key.slice(8);
          details = { withdrawalAddress: address, ...summarise(byAddress.get(address) ?? []) };
        } else {
          const proposer = proposers.data?.get(Number(group.key.slice(10)));
          details = summarise(proposer ? [proposer] : []);
        }
        const stakeAtRisk =
          details.stakeShare !== undefined && group.known > 0
            ? (details.stakeShare * group.below) / group.known
            : undefined;
        return { ...group, ...details, stakeAtRisk };
      })
      .sort((a, b) => (b.stakeAtRisk ?? -1) - (a.stakeAtRisk ?? -1) || b.below - a.below);
  }, [groups, stake.entities, stake.totalStakeEth, ranges.data, addressValidators.data, proposers.data]);

  const split = { ready: 0, below: 0, unknown: 0 };
  for (const block of checked) split[block.status] += 1;
  // The app's queries retry failures indefinitely, so a lookup that keeps failing reports a failure reason, not an error
  const lookupFailure = [proposers, ranges, addressValidators].find(query => query.failureReason)?.failureReason;
  return {
    rows,
    split,
    latestBlock: checked.length > 0 ? Math.max(...checked.map(block => block.time)) : undefined,
    from,
    to,
    isLoading: blocks.isLoading || (proposers.isLoading && !proposers.failureReason),
    error: blocks.error ?? null,
    lookupError: (lookupFailure as Error | null | undefined) ?? stake.error,
  };
}
