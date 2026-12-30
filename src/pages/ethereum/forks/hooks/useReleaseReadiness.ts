import { useMemo } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useNow } from '@/hooks/useNow';
import { useDailyByClient } from '@/pages/ethereum/clients/hooks/useDailyByClient';
import { useVersionCounts } from '@/pages/ethereum/clients/hooks/useVersionCounts';
import {
  CENSUS_TABLES,
  censusList,
  type FctPeerCountByClClientDaily,
} from '@/pages/ethereum/clients/api/client-models';
import {
  summariseNodes,
  summariseReadiness,
  totalCount,
  type ReleaseReadinessSummary,
  type RequiredRelease,
  type StateCounts,
} from '@/pages/ethereum/forks/utils/required-releases';
import { UNKNOWN_CLIENT } from '@/utils/graffiti';
import { completeBucketEnd } from '@/utils/time';

const DAY = 86400;
/** Days the trend covers */
const TREND_DAYS = 10;

export interface UseReleaseReadinessResult {
  summary: ReleaseReadinessSummary;
  /** Change of the updated share (0-1) over the day before the newest point, when that day has a point */
  gained?: number;
  /** Share (0-1) of the newest day's blocks that name no client */
  unnamedShare: number;
  isLoading: boolean;
  error: Error | null;
  /** Loads again whatever failed */
  retry: () => void;
}

/**
 * How much stake runs a required release, up to now or to activation: from the blocks of the last 24 hours, or from the
 * nodes seen on the last whole day weighted by that day's blocks per client.
 */
export function useReleaseReadiness(
  release: RequiredRelease,
  activatesAt: number,
  view: 'blocks' | 'nodes'
): UseReleaseReadinessResult {
  const queryClient = useQueryClient();
  const endMs = Math.min(useNow(60_000), activatesAt * 1000);
  const to = completeBucketEnd('hour', endMs);
  const lastDay = completeBucketEnd('day', endMs);
  // The trend's first point looks back over the day before it
  const from = to - (TREND_DAYS + 1) * DAY;
  const blocks = useVersionCounts({ grain: 'hourly', layer: 'consensus', from, to, retry: 3 });
  const nodes = useDailyByClient<FctPeerCountByClClientDaily>(
    censusList(CENSUS_TABLES.clPeers),
    CENSUS_TABLES.clPeers,
    view === 'nodes' ? {} : null,
    lastDay - TREND_DAYS * DAY,
    lastDay
  );

  const summary = useMemo(
    () =>
      view === 'nodes'
        ? summariseNodes(nodes.rows, blocks.rows, release)
        : summariseReadiness(blocks.rows, release, from, to),
    [view, nodes.rows, blocks.rows, release, from, to]
  );
  const gained = useMemo(() => {
    const updatedShare = ({ counts }: { counts: StateCounts }): number => counts.updated / totalCount(counts);
    const last = summary.trend.at(-1);
    const before = last && summary.trend.find(point => point.time === last.time - DAY);
    return before && updatedShare(last) - updatedShare(before);
  }, [summary]);
  const unnamedShare = useMemo(() => {
    const day = summary.trend.at(-1)?.time ?? 0;
    const rows = blocks.rows.filter(row => row.time >= day && row.time < day + DAY);
    const count = (list: typeof rows): number => list.reduce((total, row) => total + row.count, 0);
    const unnamed = count(rows.filter(row => !row.client || row.client === UNKNOWN_CLIENT));
    return rows.length > 0 ? unnamed / count(rows) : 0;
  }, [blocks.rows, summary]);

  return {
    summary,
    gained,
    unnamedShare,
    isLoading: blocks.isLoading || (view === 'nodes' && nodes.isLoading),
    error: blocks.error ?? (view === 'nodes' ? nodes.error : null),
    retry: () =>
      void queryClient.refetchQueries({
        queryKey: ['client-pages'],
        predicate: query => query.state.status === 'error',
      }),
  };
}
