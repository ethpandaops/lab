import { useMemo, useState } from 'react';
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
  BLOCK_WINDOW_HOURS,
  knownOnly,
  summariseNodes,
  summariseReadiness,
  totalCount,
  type ReleaseReadinessSummary,
  type RequiredRelease,
  type StakeCounted,
  type StateCounts,
} from '@/pages/ethereum/forks/utils/required-releases';
import { projectRelease, type ForecastPoint } from '@/pages/ethereum/forks/utils/release-projection';
import { UNKNOWN_CLIENT } from '@/utils/graffiti';
import { completeBucketEnd } from '@/utils/time';

const DAY = 86400;
const BLOCK_WINDOW = BLOCK_WINDOW_HOURS * 3600;

/** From blocks, whichever view is open */
export interface Forecast {
  points: ForecastPoint[];
  /** Share (0-1) of all stake that blocks can't tell */
  unknownShare: number;
}

interface Numbers {
  summary: ReleaseReadinessSummary;
  /** Change of the updated share (0-1) over the day before the newest point, when that day has a point */
  gained?: number;
  /** Share (0-1) of the blocks behind the newest point that name no client */
  unnamedShare: number;
  /** Share (0-1) of all stake that can't be told, whichever stake the summary counts */
  unknownShare: number;
  /** The updated share of all stake expected from the last hour to activation, when the blocks can carry a projection */
  forecast?: Forecast;
}

export interface UseReleaseReadinessResult extends Numbers {
  /** Whether the numbers count everything they should, now or when they last loaded */
  isComplete: boolean;
  isLoading: boolean;
  /** Set when the newest numbers failed to load; the others are then the last that loaded for this view, if any did */
  error: Error | null;
  /** Loads again whatever failed */
  retry: () => void;
}

const unknownOf = ({ latest }: ReleaseReadinessSummary): number => latest.unknown / totalCount(latest);

/**
 * How much stake runs a required release, up to now or to activation: from the blocks of the last 12 hours, or from the
 * nodes seen on the last whole day weighted by that day's blocks per client.
 */
export function useReleaseReadiness(
  release: RequiredRelease,
  activatesAt: number,
  view: 'blocks' | 'nodes',
  stake: StakeCounted
): UseReleaseReadinessResult {
  const queryClient = useQueryClient();
  const endMs = Math.min(useNow(60_000), activatesAt * 1000);
  const to = completeBucketEnd('hour', endMs);
  const lastDay = completeBucketEnd('day', endMs);
  const since = Date.parse(`${release.since}T00:00:00Z`) / 1000;
  // The trend's first point looks back over the window before it
  const from = since - BLOCK_WINDOW;
  const blocks = useVersionCounts({ grain: 'hourly', layer: 'consensus', from, to, retry: 3 });
  const nodes = useDailyByClient<FctPeerCountByClClientDaily>(
    censusList(CENSUS_TABLES.clPeers),
    CENSUS_TABLES.clPeers,
    // Loaded for either view, so switching has both ends to move between
    {},
    since,
    lastDay
  );

  const byBlocks = useMemo(() => summariseReadiness(blocks.rows, release, from, to), [blocks.rows, release, from, to]);
  const byNodes = useMemo(
    () => (view === 'nodes' ? summariseNodes(nodes.rows, blocks.rows, release) : undefined),
    [view, nodes.rows, blocks.rows, release]
  );
  const full = byNodes ?? byBlocks;
  const summary = useMemo(() => (stake === 'known' ? knownOnly(full) : full), [stake, full]);
  const unknownShare = unknownOf(full);
  const gained = useMemo(() => {
    const updatedShare = ({ counts }: { counts: StateCounts }): number => counts.updated / totalCount(counts);
    const last = summary.trend.at(-1);
    const before = last && summary.trend.find(point => point.time === last.time - DAY);
    return before && updatedShare(last) - updatedShare(before);
  }, [summary]);
  const unnamedShare = useMemo(() => {
    const last = summary.trend.at(-1)?.time ?? 0;
    // A point is the end of its window for blocks, and the start of its day for nodes
    const [start, end] = view === 'nodes' ? [last, last + DAY] : [last - BLOCK_WINDOW, last];
    const rows = blocks.rows.filter(row => row.time >= start && row.time < end);
    const count = (list: typeof rows): number => list.reduce((total, row) => total + row.count, 0);
    const unnamed = count(rows.filter(row => !row.client || row.client === UNKNOWN_CLIENT));
    return rows.length > 0 ? unnamed / count(rows) : 0;
  }, [view, blocks.rows, summary]);

  const forecast = useMemo(() => {
    const points = projectRelease(blocks.rows, release, to, activatesAt);
    return points && { points, unknownShare: unknownOf(byBlocks) };
  }, [blocks.rows, byBlocks, release, to, activatesAt]);

  const isLoading = blocks.isLoading || (view === 'nodes' && nodes.isLoading);
  const error = blocks.error ?? (view === 'nodes' ? nodes.error : null);
  // A failed chunk leaves the rows incomplete, so the last complete numbers stand in for them
  const [loaded, setLoaded] = useState<{ view: typeof view; stake: StakeCounted } & Numbers>();
  if (!isLoading && !error && totalCount(summary.latest) > 0 && loaded?.summary !== summary) {
    setLoaded({ view, stake, unknownShare, summary, gained, unnamedShare, forecast });
  }
  const last = loaded?.view === view && loaded.stake === stake ? loaded : undefined;
  const current = (error && last) || { unknownShare, summary, gained, unnamedShare, forecast };

  return {
    summary: current.summary,
    gained: current.gained,
    unnamedShare: current.unnamedShare,
    unknownShare: current.unknownShare,
    forecast: current.forecast,
    isComplete: !isLoading && (!error || !!last),
    isLoading,
    error,
    retry: () =>
      void queryClient.refetchQueries({
        queryKey: ['client-pages'],
        predicate: query => query.state.status === 'error',
      }),
  };
}
