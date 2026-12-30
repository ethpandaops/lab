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

/** What the rows add up to, before a choice of stake */
interface Counted {
  /** Counts of all stake */
  full: ReleaseReadinessSummary;
  /** Share (0-1) of the newest day's blocks that name no client; 0 unless nodes are counted */
  unnamedShare: number;
  /** The updated share of all stake expected from the last hour to activation, when the blocks can carry a projection */
  forecast?: Forecast;
}

export interface UseReleaseReadinessResult extends Omit<Counted, 'full'> {
  summary: ReleaseReadinessSummary;
  /** Change of the updated share (0-1) over the day before the newest point, when that day has a point */
  gained?: number;
  /** The highest updated share (0-1) of known stake so far, which no share on the page tops */
  peak: number;
  /** Share (0-1) of all stake that can't be told, whichever stake the summary counts */
  unknownShare: number;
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
  const unnamedShare = useMemo(() => {
    const day = byNodes?.trend.at(-1)?.time;
    if (day === undefined) return 0;
    const rows = blocks.rows.filter(row => row.time >= day && row.time < day + DAY);
    const count = (list: typeof rows): number => list.reduce((total, row) => total + row.count, 0);
    const unnamed = count(rows.filter(row => !row.client || row.client === UNKNOWN_CLIENT));
    return rows.length > 0 ? unnamed / count(rows) : 0;
  }, [byNodes, blocks.rows]);

  const forecast = useMemo(() => {
    const points = projectRelease(blocks.rows, release, to, activatesAt);
    return points && { points, unknownShare: unknownOf(byBlocks) };
  }, [blocks.rows, byBlocks, release, to, activatesAt]);

  const isLoading = blocks.isLoading || (view === 'nodes' && nodes.isLoading);
  const error = blocks.error ?? (view === 'nodes' ? nodes.error : null);
  // A failed chunk leaves the rows incomplete, so the last complete numbers stand in for them
  const [loaded, setLoaded] = useState<{ view: typeof view } & Counted>();
  if (!isLoading && !error && totalCount(full.latest) > 0 && loaded?.full !== full) {
    setLoaded({ view, full, unnamedShare, forecast });
  }
  const last = loaded?.view === view ? loaded : undefined;
  const current = (error && last) || { full, unnamedShare, forecast };
  const { full: counted } = current;
  const summary = useMemo(() => (stake === 'known' ? knownOnly(counted) : counted), [stake, counted]);
  const gained = useMemo(() => {
    const updatedShare = ({ counts }: { counts: StateCounts }): number => counts.updated / totalCount(counts);
    const newest = summary.trend.at(-1);
    const before = newest && summary.trend.find(point => point.time === newest.time - DAY);
    return before && updatedShare(newest) - updatedShare(before);
  }, [summary]);
  const peak = useMemo(
    () => Math.max(0, ...knownOnly(counted).trend.map(({ counts }) => counts.updated / totalCount(counts))),
    [counted]
  );

  return {
    summary,
    gained,
    peak,
    unnamedShare: current.unnamedShare,
    unknownShare: unknownOf(counted),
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
