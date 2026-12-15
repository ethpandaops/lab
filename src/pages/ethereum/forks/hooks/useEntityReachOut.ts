import { useMemo } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { dimNodeServiceList, dimValidatorServiceList, intBlockGraffitiReleaseServiceList } from '@/api/sdk.gen';
import type { DimNode, DimValidator, IntBlockGraffitiRelease } from '@/api/types.gen';
import { useNetwork } from '@/hooks/useNetwork';
import { useNow } from '@/hooks/useNow';
import { fetchAllPages } from '@/utils/api-pagination';
import { useEntityStake } from '@/pages/ethereum/entities/hooks/useEntityStake';
import {
  checkBlock,
  entityKey,
  toReachOutGroups,
  type CheckedBlock,
  type ForkMinVersions,
  type ReachOutGroup,
} from '@/pages/ethereum/forks/utils/entity-readiness';

const DAY = 86400;
/** The window moves in steps this long, so its queries are reused between steps */
const STEP_SECONDS = 600;
const PAGE_SIZE = 10_000;
/** Validator indices, and withdrawal addresses, per lookup, to keep its URL short */
const INDEX_CHUNK = 200;
const ADDRESS_CHUNK = 50;
const ACTIVE_STATUSES = 'active_ongoing,active_exiting,active_slashed';
const GWEI = 1e9;
/** Rows need at least this share of the network's active stake */
const MIN_STAKE_SHARE = 0.01;
/**
 * Unlabeled withdrawal addresses proposing less than this share of the window's blocks are not looked up: with 1% of
 * stake an address proposes about 1% of blocks
 */
const MIN_ADDRESS_BLOCK_SHARE = 0.005;

export interface ReachOutRow extends ReachOutGroup {
  /** The entity's label, the variant with the most stake when dora labels it several ways */
  entity?: string;
  /** Withdrawal address an unlabeled group shares */
  withdrawalAddress?: string;
  /** Active validators the group holds */
  validators: number;
  /** Share of the network's active stake (0-1) */
  stakeShare: number;
}

export interface UseEntityReachOutResult {
  /** Groups with at least {@link MIN_STAKE_SHARE} of stake, most stake at risk first */
  rows: ReachOutRow[];
  isLoading: boolean;
  /** The blocks or stake failed to load, so there is no table */
  error: Error | null;
  /** Unlabeled withdrawal addresses failed to load, so their rows are missing */
  lookupError: Error | null;
}

/** Splits a list into chunks of `size` */
function chunk<T>(items: T[], size: number): T[][] {
  return Array.from({ length: Math.ceil(items.length / size) }, (_, i) => items.slice(i * size, (i + 1) * size));
}

/**
 * Entities, and unlabeled proposers grouped by withdrawal address, with at least 1% of stake that proposed a block
 * in the 24 hours up to `end` (unix seconds; now when omitted) with a consensus or execution client below the fork's
 * minimum, ranked by stake times the share of their checked blocks below it.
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
      return new Map(rows.flat().map(row => [row.validator_index ?? -1, row.withdrawal_address?.toLowerCase()]));
    },
    enabled: enabled && unlabeled.length > 0,
    staleTime: Infinity,
    placeholderData: keepPreviousData,
  });

  const groups = useMemo(() => {
    const groupOf = (block: CheckedBlock): string | undefined => {
      if (block.entity) return `entity:${entityKey(block.entity)}`;
      const address = proposers.data?.get(block.proposerIndex);
      return address ? `address:${address}` : undefined;
    };
    return toReachOutGroups(checked, groupOf);
  }, [checked, proposers.data]);

  const addresses = groups
    .filter(group => group.key.startsWith('address:') && group.blocks >= checked.length * MIN_ADDRESS_BLOCK_SHARE)
    .map(group => group.key.slice(8));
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

  const stake = useEntityStake('24h', enabled);
  const rows = useMemo(() => {
    const total = stake.totalStakeEth;
    if (total <= 0) return [];
    const entities = new Map<string, { entity: string; validators: number; stakeEth: number; topEth: number }>();
    for (const row of stake.entities) {
      const key = entityKey(row.entity);
      const entry = entities.get(key) ?? { entity: row.entity, validators: 0, stakeEth: 0, topEth: -1 };
      entry.validators += row.validators;
      entry.stakeEth += row.stakeEth;
      if (row.stakeEth > entry.topEth) Object.assign(entry, { entity: row.entity, topEth: row.stakeEth });
      entities.set(key, entry);
    }
    const byAddress = new Map<string, { validators: number; stakeEth: number }>();
    for (const validator of addressValidators.data ?? []) {
      const address = validator.withdrawal_address?.toLowerCase() ?? '';
      const entry = byAddress.get(address) ?? { validators: 0, stakeEth: 0 };
      entry.validators += 1;
      entry.stakeEth += (validator.effective_balance ?? 0) / GWEI;
      byAddress.set(address, entry);
    }
    return groups
      .flatMap((group): ReachOutRow[] => {
        const entity = group.key.startsWith('entity:') ? entities.get(group.key.slice(7)) : undefined;
        const address = group.key.startsWith('address:') ? group.key.slice(8) : undefined;
        const holding = entity ?? (address ? byAddress.get(address) : undefined);
        if (!holding || holding.stakeEth / total < MIN_STAKE_SHARE) return [];
        return [
          {
            ...group,
            entity: entity?.entity,
            withdrawalAddress: address,
            validators: holding.validators,
            stakeShare: holding.stakeEth / total,
          },
        ];
      })
      .sort((a, b) => (b.stakeShare * b.below) / b.known - (a.stakeShare * a.below) / a.known);
  }, [groups, stake.entities, stake.totalStakeEth, addressValidators.data]);

  // The app's queries retry failures indefinitely, so a lookup that keeps failing reports a failure reason, not an error
  const lookupFailure = [proposers, addressValidators].find(query => query.failureReason)?.failureReason;
  return {
    rows,
    isLoading: [blocks, stake, proposers, addressValidators].some(query => query.isLoading && !query.failureReason),
    error: (blocks.data ? null : blocks.failureReason) ?? (stake.entities.length > 0 ? null : stake.failureReason),
    lookupError: (lookupFailure as Error | null | undefined) ?? null,
  };
}
