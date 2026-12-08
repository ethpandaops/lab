import { useMemo } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { fctValidatorRewardTotalDailyServiceListOptions } from '@/api/@tanstack/react-query.gen';
import type { CredentialDay } from '@/pages/ethereum/validators/hooks/useCredentialHistory';
import { currentUtcDate } from '@/utils/time';

const GWEI = 1e9;

/**
 * Consensus rewards paid on the days after the first of `history`, as a share of its average stake: how much a balance
 * grew from rewards alone between the first and last snapshots. Null until loaded or with fewer than two days.
 */
export function useRewardRate(history: CredentialDay[]): {
  rewardRate: number | null;
  isLoading: boolean;
  error: Error | null;
} {
  const rewards = useQuery({
    ...fctValidatorRewardTotalDailyServiceListOptions({
      query: { day_start_date_ne: currentUtcDate(), order_by: 'day_start_date desc', page_size: history.length + 2 },
    }),
    enabled: history.length > 1,
    placeholderData: keepPreviousData,
  });

  const rewardRate = useMemo(() => {
    const rows = rewards.data?.fct_validator_reward_total_daily;
    if (!rows || history.length < 2) return null;
    const days = new Set(history.slice(1).map(d => d.day));
    const earnedEth =
      rows
        .filter(r => days.has(r.day_start_date ?? ''))
        .reduce(
          (sum, r) =>
            sum +
            (r.attestation_total ?? 0) +
            (r.sync_committee_reward ?? 0) +
            (r.sync_committee_penalty ?? 0) +
            (r.proposer_total ?? 0),
          0
        ) / GWEI;
    const averageStakeEth = history.reduce((sum, d) => sum + d.totalStakeEth, 0) / history.length;
    return averageStakeEth ? earnedEth / averageStakeEth : null;
  }, [rewards.data, history]);

  return { rewardRate, isLoading: rewards.isLoading, error: rewards.error as Error | null };
}
