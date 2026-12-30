import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useNow } from '@/hooks/useNow';
import type { VersionCount } from '@/pages/ethereum/clients/utils/client-versions';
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
import { completeBucketEnd } from '@/utils/time';

const DAY = 86400;
const BLOCK_WINDOW = BLOCK_WINDOW_HOURS * 3600;
/** Whole days back from the last one that nodes may be from */
const NODES_MAX_AGE_DAYS = 2;

export interface Forecast {
  points: ForecastPoint[];
  /** Share (0-1) of all stake that blocks can't tell */
  unknownShare: number;
}

/** What the rows add up to, before a choice of stake */
interface Counted {
  /** Counts of all stake */
  full: ReleaseReadinessSummary;
  /** The blocks of the newest 12 hours */
  latest: VersionCount[];
  /** The updated share of all stake expected from the last hour to activation, when the blocks can carry a projection */
  forecast?: Forecast;
}

export interface UseReleaseReadinessResult extends Omit<Counted, 'full'> {
  /** The end of those 12 hours */
  to: number;
  summary: ReleaseReadinessSummary;
  /** Change of the updated share (0-1) over the day before the newest point, when that day has a point */
  gained?: number;
  /** The highest updated share (0-1) of known stake so far, which no share on the page tops */
  peak: number;
  /** The updated share (0-1) of all stake going by the nodes seen on a day, unless none are recent enough */
  nodes?: { day: string; updated: number };
  /** Share (0-1) of all stake that can't be told, whichever stake the summary counts */
  unknownShare: number;
  /** Whether the numbers count everything they should, now or when they last loaded */
  isComplete: boolean;
  isLoading: boolean;
  /** Set when the newest numbers failed to load; the others are then the last that loaded, if any did */
  error: Error | null;
  /** Loads again whatever failed */
  retry: () => void;
}

const unknownOf = ({ latest }: ReleaseReadinessSummary): number => latest.unknown / totalCount(latest);

/**
 * How much stake runs a required release, up to now or to activation, from the blocks of the last 12 hours; and beside
 * it, the same going by the nodes seen on the last whole day.
 */
export function useReleaseReadiness(
  release: RequiredRelease,
  activatesAt: number,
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
  const peers = useDailyByClient<FctPeerCountByClClientDaily>(
    censusList(CENSUS_TABLES.clPeers),
    CENSUS_TABLES.clPeers,
    {},
    lastDay - NODES_MAX_AGE_DAYS * DAY,
    lastDay
  );

  const full = useMemo(() => summariseReadiness(blocks.rows, release, from, to), [blocks.rows, release, from, to]);
  const forecast = useMemo(() => {
    const points = projectRelease(blocks.rows, release, to, activatesAt);
    return points && { points, unknownShare: unknownOf(full) };
  }, [blocks.rows, full, release, to, activatesAt]);

  const latest = useMemo(() => blocks.rows.filter(row => row.time >= to - BLOCK_WINDOW), [blocks.rows, to]);

  const { isLoading, error } = blocks;
  // A failed chunk leaves the rows incomplete, so the last complete numbers stand in for them
  const [loaded, setLoaded] = useState<Counted>();
  if (!isLoading && !error && totalCount(full.latest) > 0 && loaded?.full !== full)
    setLoaded({ full, latest, forecast });
  const current = (error && loaded) || { full, latest, forecast };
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
  const nodes = useMemo(() => {
    const seen = peers.error ? undefined : summariseNodes(peers.rows, blocks.rows, release);
    if (!seen) return undefined;
    return { day: seen.day, updated: seen.counts.updated };
  }, [peers.error, peers.rows, blocks.rows, release]);

  return {
    summary,
    gained,
    peak,
    nodes,
    unknownShare: unknownOf(counted),
    forecast: current.forecast,
    latest: current.latest,
    to,
    isComplete: !isLoading && (!error || !!loaded),
    isLoading,
    error,
    retry: () =>
      void queryClient.refetchQueries({
        queryKey: ['client-pages'],
        predicate: query => query.state.status === 'error',
      }),
  };
}
