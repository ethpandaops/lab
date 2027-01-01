import { useVersionCounts } from '@/pages/ethereum/clients/hooks/useVersionCounts';
import {
  BLOCK_WINDOW_HOURS,
  summariseReadiness,
  totalCount,
  type RequiredRelease,
} from '@/pages/ethereum/forks/utils/required-releases';
import { completeBucketEnd } from '@/utils/time';

/**
 * The share (0-1) of stake that looks updated for a required release, from the last 12 hours of blocks before `now`.
 * Undefined while it loads and when it can't be told.
 */
export function useUpdatedShare(release: RequiredRelease, now: number): { share?: number; isLoading: boolean } {
  const to = completeBucketEnd('hour', now * 1000);
  const from = to - BLOCK_WINDOW_HOURS * 3600;
  const { rows, isLoading, error } = useVersionCounts({ grain: 'hourly', layer: 'consensus', from, to, retry: 3 });
  const { latest } = summariseReadiness(rows, release, from, to);
  const total = totalCount(latest);
  return { share: isLoading || error || total === 0 ? undefined : latest.updated / total, isLoading };
}
