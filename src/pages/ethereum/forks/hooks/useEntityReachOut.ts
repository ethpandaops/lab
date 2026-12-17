import { useMemo } from 'react';
import { keepPreviousData, useQueries, useQuery, type UseQueryResult } from '@tanstack/react-query';
import { fctAttestationParticipationRateHourlyServiceList, intBlockGraffitiReleaseServiceList } from '@/api/sdk.gen';
import type { FctValidatorStakeByEntityDaily, IntBlockGraffitiRelease } from '@/api/types.gen';
import { useNetwork } from '@/hooks/useNetwork';
import { useNow } from '@/hooks/useNow';
import { fetchAllPages } from '@/utils/api-pagination';
import { useEntityStake } from '@/pages/ethereum/entities/hooks/useEntityStake';
import {
  checkBlock,
  reachOutKey,
  toReachOutGroups,
  type ForkMinVersions,
  type ReachOutGroup,
} from '@/pages/ethereum/forks/utils/entity-readiness';

const DAY = 86400;
const HOUR = 3600;
/** Days the trend covers */
const TREND_DAYS = 7;
/** Hours each trend point sums, since one hour's few hundred blocks make a noisy estimate */
const TREND_SMOOTHING_HOURS = 6;
/** The window moves in steps this long, so its queries are reused between steps */
const STEP_SECONDS = 600;
const PAGE_SIZE = 10_000;
/** Rows need at least this share of the network's active stake */
const MIN_STAKE_SHARE = 0.01;

const stakeReachOutKey = (row: FctValidatorStakeByEntityDaily): string | undefined =>
  reachOutKey(row.organisation, row.operator_organisation);

export interface ReachOutRow extends ReachOutGroup {
  /** The operator organisation running the proposers' keys, else their organisation */
  operator: string;
  /** Share of the network's active stake (0-1) */
  stakeShare: number;
}

/** How much stake looks set to stop attesting at the fork, against what finality can lose */
interface FinalityForecast {
  /** Share of all stake (0-1) estimated to drop off: participation times the share of checked blocks below the minimum */
  dropShare: number;
  /** The part of `dropShare` from operators under 1% of stake and unattributed proposers, which get no row */
  otherShare: number;
  /**
   * The same estimate and margin for each hour of the last {@link TREND_DAYS} days, each from the blocks of the
   * {@link TREND_SMOOTHING_HOURS} hours up to it and that hour's participation
   */
  hourly: Array<{ hour: number; dropShare: number; marginShare: number }>;
  /** Share of all stake (0-1) that can drop off before participation falls under two thirds */
  marginShare: number;
}

export interface UseEntityReachOutResult {
  /** Groups with at least {@link MIN_STAKE_SHARE} of stake, most stake at risk first */
  rows: ReachOutRow[];
  /** Undefined until the blocks and the latest hour's participation load */
  forecast?: FinalityForecast;
  isLoading: boolean;
  /** The blocks or stake failed to load, so there is no table */
  error: Error | null;
  /** Participation failed to load, so the forecast may be missing */
  lookupError: Error | null;
}

interface DayChunk {
  data: IntBlockGraffitiRelease[] | undefined;
  isLoading: boolean;
  failureReason: Error | null;
}

/** Keeps each day chunk's state; module scoped so React Query only re-runs it when a chunk changes */
function combineDays(results: Array<UseQueryResult<IntBlockGraffitiRelease[]>>): DayChunk[] {
  return results.map(result => ({
    data: result.data,
    isLoading: result.isLoading,
    failureReason: (result.failureReason as Error | null) ?? null,
  }));
}

/** The chunks' state together: their blocks once every one has loaded */
function joinChunks(chunks: DayChunk[]): DayChunk {
  return {
    data: chunks.every(chunk => chunk.data) ? chunks.flatMap(chunk => chunk.data ?? []) : undefined,
    isLoading: chunks.some(chunk => chunk.isLoading),
    failureReason: chunks.find(chunk => chunk.failureReason)?.failureReason ?? null,
  };
}

/**
 * Operator organisations, or organisations for validators without one, with at least 1% of stake that proposed a block in the 24 hours up to `end` (unix seconds;
 * now when omitted) with a consensus or execution client below the fork's minimum, ranked by stake times the share of
 * their checked blocks below it.
 */
export function useEntityReachOut(minVersions: ForkMinVersions, end?: number): UseEntityReachOutResult {
  const { currentNetwork } = useNetwork();
  const network = currentNetwork?.name;
  const nowSeconds = Math.floor(useNow(60_000) / 1000 / STEP_SECONDS) * STEP_SECONDS;
  const to = end ?? nowSeconds;
  const from = to - DAY;
  const enabled = !!network && (minVersions.consensus.size > 0 || minVersions.execution.size > 0);

  // Blocks load a UTC day at a time, so past days are fetched once and only the day in progress refreshes
  const trendFrom = Math.floor((to - TREND_DAYS * DAY) / HOUR) * HOUR - TREND_SMOOTHING_HOURS * HOUR;
  const days = useMemo(() => {
    const list: Array<{ start: number; end: number }> = [];
    for (let start = Math.floor(trendFrom / DAY) * DAY; start < to; start += DAY) {
      list.push({ start: Math.max(start, trendFrom), end: Math.min(start + DAY, to) });
    }
    return list;
  }, [trendFrom, to]);
  const dayChunks = useQueries({
    queries: days.map(day => ({
      queryKey: ['fork-reach-out', 'blocks', network, day.start, day.end],
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        fetchAllPages<IntBlockGraffitiRelease>(
          intBlockGraffitiReleaseServiceList,
          { query: { slot_start_date_time_gte: day.start, slot_start_date_time_lt: day.end, page_size: PAGE_SIZE } },
          'int_block_graffiti_release',
          signal
        ),
      enabled,
      staleTime: day.end < nowSeconds - HOUR ? Infinity : STEP_SECONDS * 1000,
      placeholderData: keepPreviousData,
    })),
    combine: combineDays,
  });
  // The table and forecast read only the days their 24 hours span, so they don't wait on, or fail with, the trend's
  const blocks = useMemo(
    () => joinChunks(dayChunks.filter((_, index) => (days[index]?.end ?? 0) > from)),
    [dayChunks, days, from]
  );
  const trendBlocks = useMemo(() => joinChunks(dayChunks), [dayChunks]);
  const checked = useMemo(
    () =>
      (blocks.data ?? [])
        .filter(row => (row.slot_start_date_time ?? 0) >= from)
        .map(row => checkBlock(row, minVersions)),
    [blocks.data, from, minVersions]
  );
  const allChecked = useMemo(
    () => (trendBlocks.data ?? []).map(row => checkBlock(row, minVersions)),
    [trendBlocks.data, minVersions]
  );

  const groups = useMemo(() => toReachOutGroups(checked, block => block.operator), [checked]);

  const participation = useQuery({
    queryKey: ['fork-reach-out', 'participation', network, to],
    queryFn: async ({ signal }) => {
      const response = await fctAttestationParticipationRateHourlyServiceList({
        query: { hour_start_date_time_gte: trendFrom, hour_start_date_time_lt: to, page_size: 1000 },
        signal,
        throwOnError: true,
      });
      return new Map(
        (response.data.fct_attestation_participation_rate_hourly ?? []).flatMap(row =>
          row.hour_start_date_time !== undefined && row.avg_participation_rate !== undefined
            ? [[row.hour_start_date_time, row.avg_participation_rate / 100] as const]
            : []
        )
      );
    },
    enabled,
    staleTime: STEP_SECONDS * 1000,
    placeholderData: keepPreviousData,
  });
  const stake = useEntityStake('24h', enabled, stakeReachOutKey);
  const rows = useMemo(() => {
    const total = stake.totalStakeEth;
    if (total <= 0) return [];
    const stakeEth = new Map(stake.entities.map(row => [row.entity, row.stakeEth]));
    return groups
      .flatMap((group): ReachOutRow[] => {
        const share = (stakeEth.get(group.key) ?? 0) / total;
        return share < MIN_STAKE_SHARE ? [] : [{ ...group, operator: group.key, stakeShare: share }];
      })
      .sort((a, b) => (b.stakeShare * b.below) / b.known - (a.stakeShare * a.below) / a.known);
  }, [groups, stake.entities, stake.totalStakeEth]);

  const rates = participation.data;
  const forecast = useMemo((): FinalityForecast | undefined => {
    const hours = [...(rates?.keys() ?? [])].sort((a, b) => b - a);
    const latest = hours[0] === undefined ? undefined : rates?.get(hours[0]);
    const below = checked.filter(block => block.status === 'below').length;
    const ready = checked.filter(block => block.status === 'ready').length;
    if (latest === undefined || below + ready === 0) return undefined;
    const listedBelow = rows.reduce((sum, row) => sum + row.below, 0);
    const byHour = new Map<number, { below: number; ready: number }>();
    for (const block of allChecked) {
      if (block.status === 'unknown') continue;
      const hour = Math.floor(block.time / HOUR) * HOUR;
      const entry = byHour.get(hour) ?? { below: 0, ready: 0 };
      entry[block.status] += 1;
      byHour.set(hour, entry);
    }
    const hourly: FinalityForecast['hourly'] = [];
    // The hour in progress holds too few blocks to plot
    for (let hour = trendFrom + TREND_SMOOTHING_HOURS * HOUR; hour + HOUR <= to; hour += HOUR) {
      let windowBelow = 0;
      let windowReady = 0;
      for (let back = 0; back < TREND_SMOOTHING_HOURS; back++) {
        const counts = byHour.get(hour - back * HOUR);
        windowBelow += counts?.below ?? 0;
        windowReady += counts?.ready ?? 0;
      }
      if (windowBelow + windowReady === 0) continue;
      const rate = rates?.get(hour) ?? latest;
      hourly.push({ hour, dropShare: (rate * windowBelow) / (windowBelow + windowReady), marginShare: rate - 2 / 3 });
    }
    return {
      dropShare: (latest * below) / (below + ready),
      otherShare: (latest * Math.max(0, below - listedBelow)) / (below + ready),
      marginShare: latest - 2 / 3,
      hourly,
    };
  }, [checked, allChecked, rows, rates, trendFrom, to]);

  // The app's queries retry failures indefinitely, so a lookup that keeps failing reports a failure reason, not an error
  return {
    rows,
    forecast,
    isLoading: [blocks, stake, participation].some(query => query.isLoading && !query.failureReason),
    error: (blocks.data ? null : blocks.failureReason) ?? (stake.entities.length > 0 ? null : stake.failureReason),
    lookupError: (participation.failureReason as Error | null) ?? null,
  };
}
