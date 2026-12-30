import { useMemo } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { FctValidatorStakeByEntityDaily } from '@/api/types.gen';
import { useVersionCounts } from '@/pages/ethereum/clients/hooks/useVersionCounts';
import type { VersionCount } from '@/pages/ethereum/clients/utils/client-versions';
import { useEntityStake } from '@/pages/ethereum/entities/hooks/useEntityStake';
import { useValidatorLabels } from '@/pages/ethereum/entities/hooks/useValidatorLabels';
import { labelName } from '@/pages/ethereum/entities/utils/labels';
import {
  BLOCK_WINDOW_HOURS,
  type RequiredRelease,
  type StakeCounted,
} from '@/pages/ethereum/forks/utils/required-releases';
import {
  groupStake,
  holderOf,
  toStakeCells,
  withOperators,
  type GroupedBy,
  type StakeCell,
  type StakeGroup,
} from '@/pages/ethereum/forks/utils/stake-groups';

const stakeHolder = (row: FctValidatorStakeByEntityDaily): string | undefined =>
  holderOf(row.organisation, row.operator_organisation);

/** The part (0-1) of the blocks operators need to have. The newest hour can reach their table a little later */
const MIN_COVERAGE = 0.9;

export interface UseStakeGroupsResult {
  by: GroupedBy;
  /** One for each block, in an order that stays while the reader regroups them */
  blocks: StakeCell[];
  groups: StakeGroup[];
  /** An operator's display name */
  operatorName: (id: string) => string;
  /** Whether an id names an owner, not an operator */
  isOwner: (id: string) => boolean;
  /** Whether the names are the ones validators have on Dora, as on testnets, and not Stakalytics labels */
  isNamedByDora: boolean;
  /** Operators are still loading; clients don't need them */
  isLoading: boolean;
  /** Operators or their stake failed to load, or miss more than an hour of the blocks */
  hasFailed: boolean;
  /** Loads operators again */
  retry: () => void;
}

/**
 * The blocks of the 12 hours up to `to`, by client or by operator. Clients come from `clientBlocks` until the operators'
 * rows, which name the client too, have loaded whole. Without a `chosen` grouping it is by operator, unless they fail.
 */
export function useStakeGroups(
  release: RequiredRelease,
  to: number,
  clientBlocks: VersionCount[] | undefined,
  chosen: GroupedBy | undefined,
  stake: StakeCounted
): UseStakeGroupsResult {
  const queryClient = useQueryClient();
  const enabled = !!clientBlocks;
  const operators = useVersionCounts({
    grain: 'entity-hourly',
    layer: 'consensus',
    from: to - BLOCK_WINDOW_HOURS * 3600,
    to,
    enabled,
    retry: 3,
  });
  const {
    entities,
    totalStakeEth,
    isLoading: stakeLoading,
    failureReason,
  } = useEntityStake('24h', enabled, stakeHolder);
  const { labels, isLoading: labelsLoading } = useValidatorLabels('operator_organisation');
  const { labels: ownerLabels, isLoading: ownersLoading } = useValidatorLabels('organisation');
  const { rows, covered } = useMemo(
    () => withOperators(clientBlocks ?? [], operators.isLoading ? [] : operators.rows),
    [clientBlocks, operators.isLoading, operators.rows]
  );
  const cells = useMemo(() => toStakeCells(rows, release), [rows, release]);
  const blocks = useMemo(() => cells.flatMap(cell => Array.from({ length: cell.count }, () => cell)), [cells]);
  const shares = useMemo(() => {
    // A new day is listed a little before its stake is in, so until then the day before stands in
    const total = totalStakeEth || entities.reduce((sum, { startEth }) => sum + startEth, 0);
    if (total === 0) return undefined;
    return new Map(
      entities.map(({ entity, stakeEth, startEth }) => [entity, (totalStakeEth ? stakeEth : startEth) / total])
    );
  }, [entities, totalStakeEth]);
  const isLoading = operators.isLoading || (stakeLoading && !failureReason) || labelsLoading || ownersLoading;
  const hasFailed = enabled && !isLoading && (covered < MIN_COVERAGE || !shares);
  const by = chosen ?? (hasFailed ? 'client' : 'operator');
  const groups = useMemo(
    () => groupStake(cells, by, stake, by === 'operator' ? shares : undefined),
    [cells, by, stake, shares]
  );
  const { operatorName, isOwner } = useMemo(() => {
    const isOwner = (id: string): boolean => !labels.has(id) && ownerLabels.has(id);
    return { isOwner, operatorName: (id: string): string => labelName(isOwner(id) ? ownerLabels : labels, id) };
  }, [labels, ownerLabels]);
  const isNamedByDora = useMemo(() => {
    const sources = new Set([...labels.values()].map(({ source }) => source));
    return sources.has('dora') && !sources.has('stakalytics');
  }, [labels]);

  return {
    by,
    blocks,
    groups,
    operatorName,
    isOwner,
    isNamedByDora,
    isLoading,
    hasFailed,
    retry: () =>
      void queryClient.refetchQueries({
        type: 'active',
        predicate: ({ queryKey, state }) => state.fetchFailureCount > 0 || queryKey[1] === 'version-counts',
      }),
  };
}
