import { createBandSeries, createStatisticSeries } from '@/components/Charts/MultiLine';
import type { SeriesData } from '@/components/Charts/MultiLine';
import type { ThemeColors } from '@/hooks/useThemeColors';
import { getDataVizColors } from '@/utils/dataVizColors';
import { completeUtcDays } from '@/utils/time';
import type {
  FctBlobCountHourly,
  FctBlobCountDaily,
  FctAttestationParticipationRateHourly,
  FctAttestationParticipationRateDaily,
  FctHeadVoteCorrectnessRateHourly,
  FctHeadVoteCorrectnessRateDaily,
  FctReorgHourly,
  FctReorgDaily,
  FctMissedSlotRateHourly,
  FctMissedSlotRateDaily,
  FctBlockProposalStatusHourly,
  FctBlockProposalStatusDaily,
  FctAttestationInclusionDelayHourly,
  FctAttestationInclusionDelayDaily,
  FctProposerRewardHourly,
  FctProposerRewardDaily,
} from '@/api/types.gen';
import { formatDailyDate, formatHourlyDate } from '@/pages/ethereum/execution/overview/overview.utils';
import type { ChartConfig } from './constants';

const { DATA_COLORS } = getDataVizColors();

// Re-export shared utilities from execution overview
export {
  fillTimeKeys,
  formatTooltipDate,
  buildTooltipHtml,
  type TooltipSection,
} from '@/pages/ethereum/execution/overview/overview.utils';

/** Formats a band range */
export function formatBand(lower: number | undefined, upper: number | undefined): string {
  const l = lower ?? 0;
  const u = upper ?? 0;
  return `${l.toFixed(2)} – ${u.toFixed(2)}`;
}

/**
 * Computes the inclusive start date (YYYY-MM-DD, UTC) for a daily window of `days` complete UTC days, ending
 * yesterday. Returns undefined for an unbounded ("all") window.
 */
export function dailyWindowStartDate(days: number | null, now: number = Date.now()): string | undefined {
  if (days === null) return undefined;
  return completeUtcDays(days, now)[0];
}

/**
 * Trims daily records to those on or after `startDate` (inclusive, string comparison on YYYY-MM-DD).
 * The daily API endpoints have no range filter on their primary key, so the window is applied client-side.
 * A nullish `startDate` (the "all" window) returns the records unchanged.
 */
export function trimDailyRecords<T extends { day_start_date?: string }>(
  records: T[] | undefined,
  startDate: string | undefined
): T[] {
  if (!records) return [];
  if (!startDate) return records;
  return records.filter(r => (r.day_start_date ?? '') >= startDate);
}

/** Builds chart series config from blob count records aligned to unified time keys */
export function buildBlobCountChartConfig(
  records: (FctBlobCountHourly | FctBlobCountDaily)[],
  unifiedKeys: string[],
  isDaily: boolean,
  maxBlobValues?: (number | null)[]
): ChartConfig {
  const byKey = new Map<string, FctBlobCountHourly | FctBlobCountDaily>();
  for (const r of records) {
    const key = isDaily
      ? ((r as FctBlobCountDaily).day_start_date ?? '')
      : String((r as FctBlobCountHourly).hour_start_date_time ?? '');
    byKey.set(key, r);
  }

  const labels = unifiedKeys.map(k => (isDaily ? formatDailyDate(k) : formatHourlyDate(Number(k))));

  const minValues = unifiedKeys.map(k => {
    const r = byKey.get(k);
    return r ? Math.max(0, r.min_blob_count ?? 0) : null;
  });
  const maxValues = unifiedKeys.map(k => {
    const r = byKey.get(k);
    return r ? Math.max(0, r.max_blob_count ?? 0) : null;
  });
  const p5Values = unifiedKeys.map(k => {
    const r = byKey.get(k);
    return r ? Math.max(0, r.p05_blob_count ?? 0) : null;
  });
  const p95Values = unifiedKeys.map(k => {
    const r = byKey.get(k);
    return r ? Math.max(0, r.p95_blob_count ?? 0) : null;
  });
  const lowerBandValues = unifiedKeys.map(k => {
    const r = byKey.get(k);
    return r ? Math.max(0, r.lower_band_blob_count ?? 0) : null;
  });
  const upperBandValues = unifiedKeys.map(k => {
    const r = byKey.get(k);
    return r ? Math.max(0, r.upper_band_blob_count ?? 0) : null;
  });
  const avgValues = unifiedKeys.map(k => {
    const r = byKey.get(k);
    return r ? Math.max(0, r.avg_blob_count ?? 0) : null;
  });
  const medianValues = unifiedKeys.map(k => {
    const r = byKey.get(k);
    return r ? Math.max(0, r.p50_blob_count ?? 0) : null;
  });
  const movingAvgValues = unifiedKeys.map(k => {
    const r = byKey.get(k);
    return r ? Math.max(0, r.moving_avg_blob_count ?? 0) : null;
  });

  const series: SeriesData[] = [
    createStatisticSeries('Average', avgValues, {
      color: DATA_COLORS.emerald,
      lineWidth: 2.5,
      group: 'Statistics',
    }),
    createStatisticSeries('Moving Avg', movingAvgValues, {
      color: DATA_COLORS.cyan,
      lineWidth: 2,
      group: 'Statistics',
    }),
    createStatisticSeries('Median', medianValues, {
      color: DATA_COLORS.purple,
      lineWidth: 1.5,
      lineStyle: 'dotted',
      group: 'Statistics',
    }),
    ...createBandSeries('Bollinger', 'blob-bollinger', lowerBandValues, upperBandValues, {
      color: DATA_COLORS.amber,
      opacity: 0.15,
      group: 'Bands',
      initiallyVisible: false,
    }),
    ...createBandSeries('P5/P95', 'blob-percentile', p5Values, p95Values, {
      color: DATA_COLORS.indigo,
      opacity: 0.1,
      group: 'Bands',
    }),
    ...createBandSeries('Min/Max', 'blob-minmax', minValues, maxValues, {
      color: DATA_COLORS.slate,
      opacity: 0.06,
      group: 'Bands',
      initiallyVisible: false,
    }),
  ];

  if (maxBlobValues?.length) {
    series.push(
      createStatisticSeries('Max Blobs', maxBlobValues, {
        color: DATA_COLORS.red,
        lineWidth: 2,
        lineStyle: 'dashed',
        group: 'Statistics',
      })
    );
  }

  return { labels, series };
}

/** Builds chart series config from attestation participation rate records aligned to unified time keys */
export function buildAttestationParticipationChartConfig(
  records: (FctAttestationParticipationRateHourly | FctAttestationParticipationRateDaily)[],
  unifiedKeys: string[],
  isDaily: boolean
): ChartConfig {
  const byKey = new Map<string, FctAttestationParticipationRateHourly | FctAttestationParticipationRateDaily>();
  for (const r of records) {
    const key = isDaily
      ? ((r as FctAttestationParticipationRateDaily).day_start_date ?? '')
      : String((r as FctAttestationParticipationRateHourly).hour_start_date_time ?? '');
    byKey.set(key, r);
  }

  const labels = unifiedKeys.map(k => (isDaily ? formatDailyDate(k) : formatHourlyDate(Number(k))));

  const getValue = (
    k: string,
    field: keyof FctAttestationParticipationRateHourly & keyof FctAttestationParticipationRateDaily
  ): number | null => {
    const r = byKey.get(k);
    return r ? Math.max(0, (r as Record<string, number>)[field] ?? 0) : null;
  };

  const avgValues = unifiedKeys.map(k => getValue(k, 'avg_participation_rate'));
  const movingAvgValues = unifiedKeys.map(k => getValue(k, 'moving_avg_participation_rate'));
  const medianValues = unifiedKeys.map(k => getValue(k, 'p50_participation_rate'));
  const lowerBandValues = unifiedKeys.map(k => getValue(k, 'lower_band_participation_rate'));
  const upperBandValues = unifiedKeys.map(k => getValue(k, 'upper_band_participation_rate'));
  const p5Values = unifiedKeys.map(k => getValue(k, 'p05_participation_rate'));
  const p95Values = unifiedKeys.map(k => getValue(k, 'p95_participation_rate'));
  const minValues = unifiedKeys.map(k => getValue(k, 'min_participation_rate'));
  const maxValues = unifiedKeys.map(k => getValue(k, 'max_participation_rate'));

  return {
    labels,
    series: [
      createStatisticSeries('Average', avgValues, {
        color: DATA_COLORS.emerald,
        lineWidth: 2.5,
        group: 'Statistics',
      }),
      createStatisticSeries('Moving Avg', movingAvgValues, {
        color: DATA_COLORS.cyan,
        lineWidth: 2,
        group: 'Statistics',
      }),
      createStatisticSeries('Median', medianValues, {
        color: DATA_COLORS.purple,
        lineWidth: 1.5,
        lineStyle: 'dotted',
        group: 'Statistics',
      }),
      ...createBandSeries('Bollinger', 'attn-bollinger', lowerBandValues, upperBandValues, {
        color: DATA_COLORS.amber,
        opacity: 0.15,
        group: 'Bands',
        initiallyVisible: false,
      }),
      ...createBandSeries('P5/P95', 'attn-percentile', p5Values, p95Values, {
        color: DATA_COLORS.indigo,
        opacity: 0.1,
        group: 'Bands',
      }),
      ...createBandSeries('Min/Max', 'attn-minmax', minValues, maxValues, {
        color: DATA_COLORS.slate,
        opacity: 0.06,
        group: 'Bands',
        initiallyVisible: false,
      }),
    ],
  };
}

/** Builds chart series config from head vote correctness rate records */
export function buildHeadVoteCorrectnessChartConfig(
  records: (FctHeadVoteCorrectnessRateHourly | FctHeadVoteCorrectnessRateDaily)[],
  unifiedKeys: string[],
  isDaily: boolean
): ChartConfig {
  const byKey = new Map<string, FctHeadVoteCorrectnessRateHourly | FctHeadVoteCorrectnessRateDaily>();
  for (const r of records) {
    const key = isDaily
      ? ((r as FctHeadVoteCorrectnessRateDaily).day_start_date ?? '')
      : String((r as FctHeadVoteCorrectnessRateHourly).hour_start_date_time ?? '');
    byKey.set(key, r);
  }

  const labels = unifiedKeys.map(k => (isDaily ? formatDailyDate(k) : formatHourlyDate(Number(k))));

  const getValue = (k: string, field: string): number | null => {
    const r = byKey.get(k);
    return r ? Math.max(0, (r as Record<string, number>)[field] ?? 0) : null;
  };

  return {
    labels,
    series: [
      createStatisticSeries(
        'Average',
        unifiedKeys.map(k => getValue(k, 'avg_head_vote_rate')),
        {
          color: DATA_COLORS.emerald,
          lineWidth: 2.5,
          group: 'Statistics',
        }
      ),
      createStatisticSeries(
        'Moving Avg',
        unifiedKeys.map(k => getValue(k, 'moving_avg_head_vote_rate')),
        {
          color: DATA_COLORS.cyan,
          lineWidth: 2,
          group: 'Statistics',
        }
      ),
      createStatisticSeries(
        'Median',
        unifiedKeys.map(k => getValue(k, 'p50_head_vote_rate')),
        {
          color: DATA_COLORS.purple,
          lineWidth: 1.5,
          lineStyle: 'dotted',
          group: 'Statistics',
        }
      ),
      ...createBandSeries(
        'Bollinger',
        'hv-bollinger',
        unifiedKeys.map(k => getValue(k, 'lower_band_head_vote_rate')),
        unifiedKeys.map(k => getValue(k, 'upper_band_head_vote_rate')),
        { color: DATA_COLORS.amber, opacity: 0.15, group: 'Bands', initiallyVisible: false }
      ),
      ...createBandSeries(
        'P5/P95',
        'hv-percentile',
        unifiedKeys.map(k => getValue(k, 'p05_head_vote_rate')),
        unifiedKeys.map(k => getValue(k, 'p95_head_vote_rate')),
        { color: DATA_COLORS.indigo, opacity: 0.1, group: 'Bands' }
      ),
      ...createBandSeries(
        'Min/Max',
        'hv-minmax',
        unifiedKeys.map(k => getValue(k, 'min_head_vote_rate')),
        unifiedKeys.map(k => getValue(k, 'max_head_vote_rate')),
        { color: DATA_COLORS.slate, opacity: 0.06, group: 'Bands', initiallyVisible: false }
      ),
    ],
  };
}

export const DEPTH_COLORS = [
  DATA_COLORS.rose,
  DATA_COLORS.orange,
  DATA_COLORS.yellow,
  DATA_COLORS.green,
  DATA_COLORS.cyan,
  DATA_COLORS.violet,
  DATA_COLORS.pink,
];

/**
 * Whether a time key's bucket (an hour's unix seconds, or a YYYY-MM-DD UTC day) overlaps a table's bounds
 * (unix seconds). Without bounds nothing counts as covered.
 */
export function isBucketCovered(
  key: string,
  isDaily: boolean,
  bounds: { min: number; max: number } | undefined
): boolean {
  if (!bounds) return false;
  const start = isDaily ? Date.parse(`${key}T00:00:00Z`) / 1000 : Number(key);
  const end = start + (isDaily ? 86400 : 3600);
  return end > bounds.min && start <= bounds.max;
}

/**
 * Builds stacked bar chart config from reorg records grouped by depth. Records hold only non-zero counts, so a
 * bucket inside the table's bounds without a record is 0, and one outside them has no data (null).
 */
export function buildReorgChartConfig(
  records: (FctReorgHourly | FctReorgDaily)[],
  unifiedKeys: string[],
  isDaily: boolean,
  bounds: { min: number; max: number } | undefined
): ChartConfig {
  const labels = unifiedKeys.map(k => (isDaily ? formatDailyDate(k) : formatHourlyDate(Number(k))));

  // Group records by time key, then by depth
  const byKeyAndDepth = new Map<string, Map<number, number>>();
  // Depth 1 always has a series, so a window without reorgs still draws its zeros
  const allDepths = new Set<number>([1]);

  for (const r of records) {
    const key = isDaily
      ? ((r as FctReorgDaily).day_start_date ?? '')
      : String((r as FctReorgHourly).hour_start_date_time ?? '');
    const depth = r.depth ?? 1;
    const count = r.reorg_count ?? 0;

    allDepths.add(depth);
    if (!byKeyAndDepth.has(key)) byKeyAndDepth.set(key, new Map());
    byKeyAndDepth.get(key)!.set(depth, count);
  }

  const sortedDepths = [...allDepths].sort((a, b) => a - b);

  const series: SeriesData[] = sortedDepths.map((depth, i) => ({
    name: `Depth ${depth}`,
    data: unifiedKeys.map(k => byKeyAndDepth.get(k)?.get(depth) ?? (isBucketCovered(k, isDaily, bounds) ? 0 : null)),
    color: DEPTH_COLORS[i % DEPTH_COLORS.length],
    seriesType: 'bar' as const,
    stack: 'reorgs',
    group: 'Depth',
  }));

  return { labels, series };
}

/** Whether orphaned blocks are known for a whole bucket: it starts at or after the head table's first slot */
export function orphansKnown(key: string, isDaily: boolean, orphansKnownFrom: number | undefined): boolean {
  if (orphansKnownFrom === undefined) return false;
  const start = isDaily ? Date.parse(`${key}T00:00:00Z`) / 1000 : Number(key);
  return start >= orphansKnownFrom;
}

/** Slot counts by proposal status, for one hour or day */
export interface ProposalStatusCounts {
  canonical: number;
  missed: number;
  orphaned: number;
  total: number;
}

/** Proposal status counts by time key */
export function proposalStatusCounts(
  records: (FctBlockProposalStatusHourly | FctBlockProposalStatusDaily)[],
  isDaily: boolean
): Map<string, ProposalStatusCounts> {
  const byKey = new Map<string, ProposalStatusCounts>();
  for (const r of records) {
    const key = isDaily
      ? ((r as FctBlockProposalStatusDaily).day_start_date ?? '')
      : String((r as FctBlockProposalStatusHourly).hour_start_date_time ?? '');
    const counts = byKey.get(key) ?? { canonical: 0, missed: 0, orphaned: 0, total: 0 };
    const status = r.status;
    const count = r.slot_count ?? 0;
    if (status === 'canonical' || status === 'missed' || status === 'orphaned') counts[status] += count;
    counts.total += count;
    byKey.set(key, counts);
  }
  return byKey;
}

/**
 * Builds the proposal status chart: the share of slots without a canonical block, stacked by why, and its moving
 * average. Orphaned blocks are only known from `orphansKnownFrom` (the head table's first slot); buckets before it
 * show one "missed or orphaned" share instead of a split.
 */
export function buildProposalStatusChartConfig(
  records: (FctBlockProposalStatusHourly | FctBlockProposalStatusDaily)[],
  missedRateRecords: (FctMissedSlotRateHourly | FctMissedSlotRateDaily)[],
  unifiedKeys: string[],
  isDaily: boolean,
  orphansKnownFrom: number | undefined,
  themeColors: ThemeColors
): ChartConfig {
  const labels = unifiedKeys.map(k => (isDaily ? formatDailyDate(k) : formatHourlyDate(Number(k))));
  const counts = proposalStatusCounts(records, isDaily);
  const movingAvg = new Map<string, number | undefined>();
  for (const r of missedRateRecords) {
    const key = isDaily
      ? ((r as FctMissedSlotRateDaily).day_start_date ?? '')
      : String((r as FctMissedSlotRateHourly).hour_start_date_time ?? '');
    movingAvg.set(key, r.moving_avg_missed_rate);
  }

  const share = (k: string, known: boolean, pick: (c: ProposalStatusCounts) => number): number | null => {
    const c = counts.get(k);
    if (!c || c.total === 0 || orphansKnown(k, isDaily, orphansKnownFrom) !== known) return null;
    return Number(((pick(c) / c.total) * 100).toFixed(4));
  };
  const stacked = (name: string, color: string, data: (number | null)[], stack: string): SeriesData => ({
    name,
    data,
    color,
    showArea: true,
    stack,
    group: 'Status',
  });

  const series: SeriesData[] = [
    stacked(
      'Missed',
      themeColors.danger,
      unifiedKeys.map(k => share(k, true, c => c.missed)),
      'known'
    ),
    stacked(
      'Orphaned',
      themeColors.warning,
      unifiedKeys.map(k => share(k, true, c => c.orphaned)),
      'known'
    ),
    stacked(
      'Missed or orphaned',
      themeColors.muted,
      unifiedKeys.map(k => share(k, false, c => c.missed + c.orphaned)),
      'unknown'
    ),
  ].filter(s => s.data.some(v => v !== null));

  const avgValues = unifiedKeys.map(k => {
    const v = movingAvg.get(k);
    return v != null ? Math.max(0, v) : null;
  });
  if (avgValues.some(v => v !== null)) {
    series.push(
      createStatisticSeries('Missed or orphaned, moving avg', avgValues, {
        color: DATA_COLORS.cyan,
        lineWidth: 2,
        group: 'Statistics',
      })
    );
  }

  return { labels, series };
}

/** Theme color per block proposal / payload status */
const STATUS_COLORS: Record<string, 'success' | 'warning' | 'danger'> = {
  delivered: 'success',
  absent: 'danger',
  canonical: 'success',
  orphaned: 'warning',
  missed: 'danger',
};

/** Series names for statuses whose stored value doesn't say what it counts, such as the PTC's vote */
const STATUS_NAMES: Record<string, string> = {
  delivered: 'Voted present',
  absent: 'Voted absent',
};

/** Builds line chart config from block proposal status records as rates (% of total) */
export function buildBlockProposalStatusChartConfig(
  records: (FctBlockProposalStatusHourly | FctBlockProposalStatusDaily)[],
  unifiedKeys: string[],
  isDaily: boolean,
  themeColors: ThemeColors
): ChartConfig {
  const labels = unifiedKeys.map(k => (isDaily ? formatDailyDate(k) : formatHourlyDate(Number(k))));

  const byKeyAndStatus = new Map<string, Map<string, number>>();
  const allStatuses = new Set<string>();

  for (const r of records) {
    const key = isDaily
      ? ((r as FctBlockProposalStatusDaily).day_start_date ?? '')
      : String((r as FctBlockProposalStatusHourly).hour_start_date_time ?? '');
    const status = r.status ?? 'unknown';
    const count = r.slot_count ?? 0;

    allStatuses.add(status);
    if (!byKeyAndStatus.has(key)) byKeyAndStatus.set(key, new Map());
    byKeyAndStatus.get(key)!.set(status, count);
  }

  const sortedStatuses = [...allStatuses].sort();

  // Compute total per time key for rate calculation
  const totalsByKey = new Map<string, number>();
  for (const key of unifiedKeys) {
    const statusMap = byKeyAndStatus.get(key);
    if (statusMap) {
      let total = 0;
      for (const count of statusMap.values()) total += count;
      totalsByKey.set(key, total);
    }
  }

  const series: SeriesData[] = sortedStatuses.map(status => ({
    name: STATUS_NAMES[status] ?? status.charAt(0).toUpperCase() + status.slice(1),
    data: unifiedKeys.map(k => {
      const count = byKeyAndStatus.get(k)?.get(status) ?? 0;
      const total = totalsByKey.get(k) ?? 0;
      return total > 0 ? Number(((count / total) * 100).toFixed(2)) : null;
    }),
    color: STATUS_COLORS[status] ? themeColors[STATUS_COLORS[status]] : themeColors.muted,
    group: 'Status',
  }));

  return { labels, series };
}

/** Builds chart config for attestation inclusion delay (full statistical) */
export function buildAttestationInclusionDelayChartConfig(
  records: (FctAttestationInclusionDelayHourly | FctAttestationInclusionDelayDaily)[],
  unifiedKeys: string[],
  isDaily: boolean
): ChartConfig {
  const byKey = new Map<string, FctAttestationInclusionDelayHourly | FctAttestationInclusionDelayDaily>();
  for (const r of records) {
    const key = isDaily
      ? ((r as FctAttestationInclusionDelayDaily).day_start_date ?? '')
      : String((r as FctAttestationInclusionDelayHourly).hour_start_date_time ?? '');
    byKey.set(key, r);
  }

  const labels = unifiedKeys.map(k => (isDaily ? formatDailyDate(k) : formatHourlyDate(Number(k))));

  const getValue = (k: string, field: string): number | null => {
    const r = byKey.get(k);
    return r ? Math.max(0, (r as Record<string, number>)[field] ?? 0) : null;
  };

  return {
    labels,
    series: [
      createStatisticSeries(
        'Average',
        unifiedKeys.map(k => getValue(k, 'avg_inclusion_delay')),
        {
          color: DATA_COLORS.emerald,
          lineWidth: 2.5,
          group: 'Statistics',
        }
      ),
      createStatisticSeries(
        'Moving Avg',
        unifiedKeys.map(k => getValue(k, 'moving_avg_inclusion_delay')),
        {
          color: DATA_COLORS.cyan,
          lineWidth: 2,
          group: 'Statistics',
        }
      ),
      createStatisticSeries(
        'Median',
        unifiedKeys.map(k => getValue(k, 'p50_inclusion_delay')),
        {
          color: DATA_COLORS.purple,
          lineWidth: 1.5,
          lineStyle: 'dotted',
          group: 'Statistics',
        }
      ),
      ...createBandSeries(
        'Bollinger',
        'id-bollinger',
        unifiedKeys.map(k => getValue(k, 'lower_band_inclusion_delay')),
        unifiedKeys.map(k => getValue(k, 'upper_band_inclusion_delay')),
        { color: DATA_COLORS.amber, opacity: 0.15, group: 'Bands', initiallyVisible: false }
      ),
      ...createBandSeries(
        'P5/P95',
        'id-percentile',
        unifiedKeys.map(k => getValue(k, 'p05_inclusion_delay')),
        unifiedKeys.map(k => getValue(k, 'p95_inclusion_delay')),
        { color: DATA_COLORS.indigo, opacity: 0.1, group: 'Bands' }
      ),
      ...createBandSeries(
        'Min/Max',
        'id-minmax',
        unifiedKeys.map(k => getValue(k, 'min_inclusion_delay')),
        unifiedKeys.map(k => getValue(k, 'max_inclusion_delay')),
        { color: DATA_COLORS.slate, opacity: 0.06, group: 'Bands', initiallyVisible: false }
      ),
    ],
  };
}

/** Builds chart config for proposer reward / MEV (full statistical) */
export function buildProposerRewardChartConfig(
  records: (FctProposerRewardHourly | FctProposerRewardDaily)[],
  unifiedKeys: string[],
  isDaily: boolean
): ChartConfig {
  const byKey = new Map<string, FctProposerRewardHourly | FctProposerRewardDaily>();
  for (const r of records) {
    const key = isDaily
      ? ((r as FctProposerRewardDaily).day_start_date ?? '')
      : String((r as FctProposerRewardHourly).hour_start_date_time ?? '');
    byKey.set(key, r);
  }

  const labels = unifiedKeys.map(k => (isDaily ? formatDailyDate(k) : formatHourlyDate(Number(k))));

  const getValue = (k: string, field: string): number | null => {
    const r = byKey.get(k);
    return r ? Math.max(0, (r as Record<string, number>)[field] ?? 0) : null;
  };

  return {
    labels,
    series: [
      createStatisticSeries(
        'Average',
        unifiedKeys.map(k => getValue(k, 'avg_reward_eth')),
        {
          color: DATA_COLORS.emerald,
          lineWidth: 2.5,
          group: 'Statistics',
        }
      ),
      createStatisticSeries(
        'Moving Avg',
        unifiedKeys.map(k => getValue(k, 'moving_avg_reward_eth')),
        {
          color: DATA_COLORS.cyan,
          lineWidth: 2,
          group: 'Statistics',
        }
      ),
      createStatisticSeries(
        'Median',
        unifiedKeys.map(k => getValue(k, 'p50_reward_eth')),
        {
          color: DATA_COLORS.purple,
          lineWidth: 1.5,
          lineStyle: 'dotted',
          group: 'Statistics',
        }
      ),
      ...createBandSeries(
        'Bollinger',
        'pr-bollinger',
        unifiedKeys.map(k => getValue(k, 'lower_band_reward_eth')),
        unifiedKeys.map(k => getValue(k, 'upper_band_reward_eth')),
        { color: DATA_COLORS.amber, opacity: 0.15, group: 'Bands', initiallyVisible: false }
      ),
      ...createBandSeries(
        'P5/P95',
        'pr-percentile',
        unifiedKeys.map(k => getValue(k, 'p05_reward_eth')),
        unifiedKeys.map(k => getValue(k, 'p95_reward_eth')),
        { color: DATA_COLORS.indigo, opacity: 0.1, group: 'Bands' }
      ),
      ...createBandSeries(
        'Min/Max',
        'pr-minmax',
        unifiedKeys.map(k => getValue(k, 'min_reward_eth')),
        unifiedKeys.map(k => getValue(k, 'max_reward_eth')),
        { color: DATA_COLORS.slate, opacity: 0.06, group: 'Bands', initiallyVisible: false }
      ),
    ],
  };
}
