import { useMemo } from 'react';
import { useQueryClient } from '@tanstack/react-query';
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
  toStakeCells,
  type GroupedBy,
  type StakeCell,
  type StakeGroup,
} from '@/pages/ethereum/forks/utils/stake-groups';

/** The part (0-1) of the blocks operators need to have. The newest hour can reach their table a little later */
const MIN_COVERAGE = 0.9;

const blockCount = (rows: VersionCount[]): number => rows.reduce((sum, { count }) => sum + count, 0);

export interface UseStakeGroupsResult {
  /** One for each block, in an order that stays while the reader regroups them */
  blocks: StakeCell[];
  groups: StakeGroup[];
  /** An operator's display name */
  operatorName: (id: string) => string;
  /** Operators are still loading; clients don't need them */
  isLoading: boolean;
  /** Operators failed to load, or miss more than an hour of the blocks */
  hasFailed: boolean;
  /** Loads operators again */
  retry: () => void;
}

/**
 * The blocks of the 12 hours up to `to`, by client or by operator. Clients come from `clientBlocks` until the operators'
 * rows, which name the client too, have loaded whole.
 */
export function useStakeGroups(
  release: RequiredRelease,
  to: number,
  clientBlocks: VersionCount[] | undefined,
  by: GroupedBy,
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
  } = useEntityStake('24h', enabled, 'operator');
  const { labels, isLoading: labelsLoading } = useValidatorLabels('operator_organisation');
  const isComplete =
    !operators.isLoading && blockCount(operators.rows) >= MIN_COVERAGE * blockCount(clientBlocks ?? []);

  const rows = isComplete ? operators.rows : clientBlocks;
  const cells = useMemo(() => toStakeCells(rows ?? [], release), [rows, release]);
  const blocks = useMemo(() => cells.flatMap(cell => Array.from({ length: cell.count }, () => cell)), [cells]);
  const shares = useMemo(
    () =>
      totalStakeEth > 0
        ? new Map(entities.map(({ entity, stakeEth }) => [entity, stakeEth / totalStakeEth]))
        : undefined,
    [entities, totalStakeEth]
  );
  const groups = useMemo(
    () => groupStake(cells, by, stake, by === 'operator' ? shares : undefined),
    [cells, by, stake, shares]
  );
  const operatorName = useMemo(() => (id: string) => labelName(labels, id), [labels]);

  return {
    blocks,
    groups,
    operatorName,
    isLoading: operators.isLoading || (stakeLoading && !failureReason) || labelsLoading,
    hasFailed: !operators.isLoading && !isComplete,
    retry: () => void queryClient.refetchQueries({ queryKey: ['client-pages', 'version-counts'], type: 'active' }),
  };
}
