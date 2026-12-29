import { type JSX, useMemo, useCallback, useState } from 'react';
import clsx from 'clsx';
import { useSearch, useNavigate } from '@tanstack/react-router';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { completeBucketEnd, completeUtcDays, currentUtcDate, isWithinHourlyWeek } from '@/utils/time';
import { Container } from '@/components/Layout/Container';
import { Header } from '@/components/Layout/Header';
import { Alert } from '@/components/Feedback/Alert';
import { Card } from '@/components/Layout/Card';
import { PopoutCard } from '@/components/Layout/PopoutCard';
import {
  MultiLineChart,
  createBlobScheduleMarkLines,
  createExecutionForkMarkLines,
  createForkMarkLines,
  type MultiLineChartProps,
} from '@/components/Charts/MultiLine';
import { useTableBounds } from '@/hooks/useBounds';
import { useNetwork } from '@/hooks/useNetwork';
import { useForks } from '@/hooks/useForks';
import { Toggle } from '@/components/Forms/Toggle';
import { SegmentedControl } from '@/components/Forms/SegmentedControl';
import {
  fctExecutionTpsHourlyServiceList,
  fctExecutionTpsDailyServiceList,
  fctExecutionGasUsedHourlyServiceList,
  fctExecutionGasUsedDailyServiceList,
  fctExecutionGasLimitHourlyServiceList,
  fctExecutionGasLimitDailyServiceList,
  fctExecutionGasLimitSignallingHourlyServiceList,
  fctExecutionGasLimitSignallingDailyServiceList,
  fctExecutionTransactionsHourlyServiceList,
  fctExecutionTransactionsDailyServiceList,
  fctExecutionReceiptSizeHourlyServiceList,
  fctExecutionReceiptSizeDailyServiceList,
  fctOpcodeOpsHourlyServiceList,
  fctOpcodeOpsDailyServiceList,
  fctExecutionGasDimensionHourlyServiceList,
  fctExecutionGasDimensionDailyServiceList,
  fctTransactionFailureHourlyServiceList,
  fctTransactionFailureDailyServiceList,
  fctTransactionMempoolOutcomeHourlyServiceList,
  fctTransactionMempoolOutcomeDailyServiceList,
} from '@/api/sdk.gen';
import type {
  FctExecutionTpsHourly,
  FctExecutionTpsDaily,
  FctExecutionGasUsedHourly,
  FctExecutionGasUsedDaily,
  FctExecutionGasLimitHourly,
  FctExecutionGasLimitDaily,
  FctExecutionGasLimitSignallingHourly,
  FctExecutionGasLimitSignallingDaily,
  FctExecutionTransactionsHourly,
  FctExecutionTransactionsDaily,
  FctExecutionReceiptSizeHourly,
  FctExecutionReceiptSizeDaily,
  FctOpcodeOpsHourly,
  FctOpcodeOpsDaily,
  FctExecutionGasDimensionHourly,
  FctExecutionGasDimensionDaily,
  FctTransactionFailureHourly,
  FctTransactionFailureDaily,
  FctTransactionMempoolOutcomeHourly,
  FctTransactionMempoolOutcomeDaily,
} from '@/api/types.gen';
import { formatShare, hexToRgba } from '@/utils';
import { glamsterdamActivation, splitBlocks } from '@/utils/glamsterdam';
import { getDataVizColors } from '@/utils/dataVizColors';
import { ExecutionOverviewSkeleton } from './components';
import { type TimePeriod, TIME_RANGE_CONFIG, TIME_PERIOD_OPTIONS, GAS_BANDS } from './constants';
import {
  FIRST_BLOCK_DAY,
  buildFailureSeries,
  buildSignallingSeries,
  buildStatSeries,
  buildStateSetSeries,
  buildTooltipHtml,
  buildWaitSeries,
  bucketSeconds,
  formatBigNum,
  formatBucket,
  formatBytesDecimal,
  formatCompact,
  formatCumulativeGas,
  gasPerSplitBlock,
  gasUsedStats,
  MEMPOOL_SETTLE_DAYS,
  mostBlocksEmptyOrFull,
  opcodeOpsStats,
  periodTps,
  rowTime,
  splitGapWarning,
  statTooltipSections,
  timedRows,
  waitAxisMax,
  tooltipTime,
  type TooltipSection,
} from './overview.utils';

const { DATA_COLORS } = getDataVizColors();

const DAY_SECONDS = 86_400;

/**
 * Every chart on the page draws its plot between the same edges, so the time axes, fork lines and the
 * shared crosshair line up from one chart to the next. The right edge leaves room for a secondary axis.
 */
const CHART_GRID = { left: 52, right: 56, top: 32, bottom: 28 };

/** Added to a chart's subtitle where its median line moves with how many blocks are full, not with how full they are */
const MEDIAN_JUMPS = ' Most blocks are either nearly empty or nearly full, so the median can jump between the two.';

const formatSeconds = (ms: number | null | undefined): string =>
  ms === null || ms === undefined ? '-' : `${(ms / 1000).toFixed(1)} s`;

/** Compact labels for a cumulative axis */
function formatCumulativeAxis(val: number): string {
  if (val >= 1e18) return `${(val / 1e18).toFixed(1)}E`;
  if (val >= 1e15) return `${(val / 1e15).toFixed(1)}P`;
  if (val >= 1e12) return `${(val / 1e12).toFixed(1)}T`;
  if (val >= 1e9) return `${(val / 1e9).toFixed(1)}B`;
  if (val >= 1e6) return `${(val / 1e6).toFixed(0)}M`;
  if (val >= 1e3) return `${(val / 1e3).toFixed(0)}K`;
  return String(val);
}

/** Rows of every table the page charts, for one time period */
interface OverviewData {
  period: TimePeriod;
  tps?: (FctExecutionTpsHourly | FctExecutionTpsDaily)[];
  gasUsed?: (FctExecutionGasUsedHourly | FctExecutionGasUsedDaily)[];
  gasLimit?: (FctExecutionGasLimitHourly | FctExecutionGasLimitDaily)[];
  transactions?: (FctExecutionTransactionsHourly | FctExecutionTransactionsDaily)[];
  receiptSize?: (FctExecutionReceiptSizeHourly | FctExecutionReceiptSizeDaily)[];
  opcodeOps?: (FctOpcodeOpsHourly | FctOpcodeOpsDaily)[];
  signalling?: (FctExecutionGasLimitSignallingHourly | FctExecutionGasLimitSignallingDaily)[];
  gasSplit?: (FctExecutionGasDimensionHourly | FctExecutionGasDimensionDaily)[];
  /** Daily rows for an hourly period on a network without hourly ones */
  failures?: (FctTransactionFailureHourly | FctTransactionFailureDaily)[];
  mempool?: (FctTransactionMempoolOutcomeHourly | FctTransactionMempoolOutcomeDaily)[];
  /** Newest signalling row before the period in progress, wherever the window ends */
  signallingLatest?: FctExecutionGasLimitSignallingHourly | FctExecutionGasLimitSignallingDaily;
}

/**
 * Reads every table the page charts for one time period, in parallel. Hourly periods read the
 * complete hours of the window; daily periods read complete UTC days, up to but never including today.
 */
async function fetchOverview(period: TimePeriod, signal: AbortSignal): Promise<OverviewData> {
  const config = TIME_RANGE_CONFIG[period];
  const hourlyEnd = completeBucketEnd('hour');
  const today = currentUtcDate();
  const hourly = {
    hour_start_date_time_gte: hourlyEnd - (config.days ?? 0) * DAY_SECONDS,
    hour_start_date_time_lt: hourlyEnd,
    order_by: 'hour_start_date_time asc',
    page_size: config.pageSize,
  };
  const daily = { day_start_date_ne: today, order_by: 'day_start_date desc', page_size: config.pageSize };
  const latestHour = { hour_start_date_time_lt: hourlyEnd, order_by: 'hour_start_date_time desc', page_size: 1 };
  const latestDay = { day_start_date_ne: today, order_by: 'day_start_date desc', page_size: 1 };
  const opts = { signal, throwOnError: true as const };

  if (config.dataType === 'daily') {
    const [
      tps,
      gasUsed,
      gasLimit,
      transactions,
      receiptSize,
      opcodeOps,
      gasSplit,
      failures,
      mempool,
      signalling,
      signallingLatest,
    ] = await Promise.all([
      fctExecutionTpsDailyServiceList({ query: daily, ...opts }).then(r => r.data.fct_execution_tps_daily),
      fctExecutionGasUsedDailyServiceList({ query: daily, ...opts }).then(r => r.data.fct_execution_gas_used_daily),
      fctExecutionGasLimitDailyServiceList({ query: daily, ...opts }).then(r => r.data.fct_execution_gas_limit_daily),
      fctExecutionTransactionsDailyServiceList({ query: daily, ...opts }).then(
        r => r.data.fct_execution_transactions_daily
      ),
      fctExecutionReceiptSizeDailyServiceList({ query: daily, ...opts }).then(
        r => r.data.fct_execution_receipt_size_daily
      ),
      fctOpcodeOpsDailyServiceList({ query: daily, ...opts }).then(r => r.data.fct_opcode_ops_daily),
      fctExecutionGasDimensionDailyServiceList({ query: daily, ...opts }).then(
        r => r.data.fct_execution_gas_dimension_daily
      ),
      fctTransactionFailureDailyServiceList({ query: daily, ...opts }).then(r => r.data.fct_transaction_failure_daily),
      fctTransactionMempoolOutcomeDailyServiceList({ query: daily, ...opts }).then(
        r => r.data.fct_transaction_mempool_outcome_daily
      ),
      fctExecutionGasLimitSignallingDailyServiceList({ query: daily, ...opts }).then(
        r => r.data.fct_execution_gas_limit_signalling_daily
      ),
      fctExecutionGasLimitSignallingDailyServiceList({ query: latestDay, ...opts }).then(
        r => r.data.fct_execution_gas_limit_signalling_daily?.[0]
      ),
    ]);
    return {
      period,
      tps,
      gasUsed,
      gasLimit,
      transactions,
      receiptSize,
      opcodeOps,
      gasSplit,
      failures,
      mempool,
      signalling,
      signallingLatest,
    };
  }

  const [
    tps,
    gasUsed,
    gasLimit,
    transactions,
    receiptSize,
    opcodeOps,
    gasSplit,
    failures,
    mempool,
    signalling,
    signallingLatest,
  ] = await Promise.all([
    fctExecutionTpsHourlyServiceList({ query: hourly, ...opts }).then(r => r.data.fct_execution_tps_hourly),
    fctExecutionGasUsedHourlyServiceList({ query: hourly, ...opts }).then(r => r.data.fct_execution_gas_used_hourly),
    fctExecutionGasLimitHourlyServiceList({ query: hourly, ...opts }).then(r => r.data.fct_execution_gas_limit_hourly),
    fctExecutionTransactionsHourlyServiceList({ query: hourly, ...opts }).then(
      r => r.data.fct_execution_transactions_hourly
    ),
    fctExecutionReceiptSizeHourlyServiceList({ query: hourly, ...opts }).then(
      r => r.data.fct_execution_receipt_size_hourly
    ),
    fctOpcodeOpsHourlyServiceList({ query: hourly, ...opts }).then(r => r.data.fct_opcode_ops_hourly),
    fctExecutionGasDimensionHourlyServiceList({ query: hourly, ...opts }).then(
      r => r.data.fct_execution_gas_dimension_hourly
    ),
    fctTransactionFailureHourlyServiceList({ query: hourly, ...opts }).then(async r => {
      const hours = r.data.fct_transaction_failure_hourly;
      if (hours?.length) return hours;
      const days = await fctTransactionFailureDailyServiceList({
        query: { ...daily, page_size: config.days ?? 0 },
        ...opts,
      });
      return days.data.fct_transaction_failure_daily;
    }),
    fctTransactionMempoolOutcomeHourlyServiceList({ query: hourly, ...opts }).then(
      r => r.data.fct_transaction_mempool_outcome_hourly
    ),
    fctExecutionGasLimitSignallingHourlyServiceList({ query: hourly, ...opts }).then(
      r => r.data.fct_execution_gas_limit_signalling_hourly
    ),
    fctExecutionGasLimitSignallingHourlyServiceList({ query: latestHour, ...opts }).then(
      r => r.data.fct_execution_gas_limit_signalling_hourly?.[0]
    ),
  ]);
  return {
    period,
    tps,
    gasUsed,
    gasLimit,
    transactions,
    receiptSize,
    opcodeOps,
    gasSplit,
    failures,
    mempool,
    signalling,
    signallingLatest,
  };
}

/**
 * IndexPage - Execution Overview: throughput and per-block charts on one shared time axis
 */
export function IndexPage(): JSX.Element {
  const navigate = useNavigate({ from: '/ethereum/execution/overview' });
  const { t } = useSearch({ from: '/ethereum/execution/overview' });
  const timePeriod: TimePeriod = t ?? 'all';
  const [showAnnotations, setShowAnnotations] = useState(true);

  const { currentNetwork } = useNetwork();
  // In a network's first week, 7 days of hours hold all of it and the daily tables next to nothing
  const readPeriod = isWithinHourlyWeek(currentNetwork?.genesis_time) ? '7d' : timePeriod;
  const { allForks } = useForks();
  const hasMempoolData = !!useTableBounds('fct_transaction_mempool_outcome_daily').data;

  // One query for every table, so a range change keeps the previous range's charts, complete and
  // consistent, on screen until the new range has loaded; the page doesn't collapse and jump
  const query = useQuery({
    queryKey: ['execution-overview', currentNetwork?.name, readPeriod],
    queryFn: ({ signal }) => fetchOverview(readPeriod, signal),
    placeholderData: keepPreviousData,
    enabled: !!currentNetwork,
  });
  const data = query.data;

  // Everything below describes the period of the data on screen, which lags the selection while it loads
  const shownPeriod = data?.period ?? readPeriod;
  const config = TIME_RANGE_CONFIG[shownPeriod];
  const isDaily = config.dataType === 'daily';
  const bucket = bucketSeconds(isDaily);
  const failuresAreDaily = data?.failures?.some(row => 'day_start_date' in row) ?? isDaily;
  const failureBucket = bucketSeconds(failuresAreDaily);

  const rows = useMemo(
    () => ({
      tps: timedRows(data?.tps, bucket),
      gasUsed: timedRows(data?.gasUsed, bucket),
      gasLimit: timedRows(data?.gasLimit, bucket),
      transactions: timedRows(data?.transactions, bucket),
      receiptSize: timedRows(data?.receiptSize, bucket),
      opcodeOps: timedRows(data?.opcodeOps, bucket),
      gasSplit: timedRows(data?.gasSplit, bucket),
      failures: timedRows(data?.failures, failureBucket),
      mempool: timedRows(data?.mempool, bucket),
      signalling: timedRows(data?.signalling, bucket),
    }),
    [data, bucket, failureBucket]
  );

  // The time axis every chart shares: the selected window, or for All from the earliest row of any chart.
  // Points sit at the start of their hour or day, so the axis ends at the last complete one.
  const domain = useMemo((): [number, number] | null => {
    if (!data) return null;
    if (!isDaily) {
      const end = completeBucketEnd('hour');
      const genesisHour = Math.floor((currentNetwork?.genesis_time ?? 0) / 3600) * 3600;
      const start = Math.max(end - (config.days ?? 0) * DAY_SECONDS, genesisHour);
      // An axis needs a width, which a network's first complete hour alone doesn't give it
      return [Math.min(start, end - 2 * 3600), end - 3600];
    }
    const lastDay = completeBucketEnd('day') - DAY_SECONDS;
    if (config.days !== null) return [Date.parse(`${completeUtcDays(config.days)[0]}T00:00:00Z`) / 1000, lastDay];
    const firsts = Object.values(rows)
      .map(r => r.times[0])
      .filter((v): v is number => v !== undefined);
    return firsts.length ? [Math.max(FIRST_BLOCK_DAY, Math.min(...firsts)), lastDay] : null;
  }, [data, isDaily, config.days, rows, currentNetwork?.genesis_time]);

  const xAxis = useMemo(
    (): MultiLineChartProps['xAxis'] | null =>
      domain ? { type: 'time', min: domain[0], max: domain[1], hourTicks: !isDaily } : null,
    [domain, isDaily]
  );

  // Fork, upgrade and blob schedule lines at their exact times, the same on every chart
  const forkMarkLines = useMemo(() => {
    if (!currentNetwork || !domain) return [];
    return [
      ...(allForks.length
        ? createForkMarkLines({ forks: allForks, range: domain, genesisTime: currentNetwork.genesis_time })
        : []),
      ...(currentNetwork.forks?.execution
        ? createExecutionForkMarkLines({ executionForks: currentNetwork.forks.execution, range: domain })
        : []),
      ...(currentNetwork.blob_schedule?.length
        ? createBlobScheduleMarkLines({
            blobSchedule: currentNetwork.blob_schedule,
            range: domain,
            genesisTime: currentNetwork.genesis_time,
          })
        : []),
    ];
  }, [currentNetwork, allForks, domain]);

  // When signalling data stops more than a day before the axis ends, name where it ends
  const signallingEnd = useMemo(() => {
    const latest = data?.signallingLatest ? rowTime(data.signallingLatest) : null;
    if (latest === null || !domain) return null;
    return domain[1] - latest > DAY_SECONDS ? formatBucket(latest, isDaily) : null;
  }, [data, domain, isDaily]);

  // ==========================================================================
  // Series
  // ==========================================================================

  const tpsSeries = useMemo(
    () =>
      buildStatSeries(
        rows.tps,
        r => ({
          avg: periodTps(r),
          movingAvg: r.moving_avg_tps,
          median: r.p50_tps,
          p05: r.p05_tps,
          p95: r.p95_tps,
          lowerBand: r.lower_band_tps,
          upperBand: r.upper_band_tps,
          min: r.min_tps,
          max: r.max_tps,
        }),
        'tps'
      ),
    [rows.tps]
  );

  const opsSeries = useMemo(() => buildStatSeries(rows.opcodeOps, opcodeOpsStats, 'ops'), [rows.opcodeOps]);

  const gasSeries = useMemo(
    () =>
      buildStatSeries(
        rows.gasUsed,
        gasUsedStats,
        'gas',
        [
          {
            series: { name: 'Cumulative', color: hexToRgba(DATA_COLORS.slate, 0.6), lineWidth: 1.5, yAxisIndex: 1 },
            value: (t: number) => Number(rows.gasUsed.byTime.get(t)?.cumulative_gas_used ?? 0),
          },
          ...(rows.gasLimit.byTime.size
            ? [
                {
                  series: { name: 'Gas Limit', color: DATA_COLORS.red, lineWidth: 2, lineStyle: 'dashed' as const },
                  value: (t: number) => rows.gasLimit.byTime.get(t)?.max_gas_limit ?? null,
                },
              ]
            : []),
          ...(rows.gasSplit.byTime.size
            ? [
                {
                  series: { name: 'Execution gas', color: DATA_COLORS.blue, lineWidth: 1.5 },
                  value: (t: number) => gasPerSplitBlock(rows.gasSplit.byTime.get(t), 'execution_gas_used'),
                },
                {
                  series: { name: 'State gas', color: DATA_COLORS.orange, lineWidth: 1.5 },
                  value: (t: number) => gasPerSplitBlock(rows.gasSplit.byTime.get(t), 'state_gas_used'),
                },
              ]
            : []),
        ].map(line => ({ ...line, series: { ...line.series, group: 'Statistics' } }))
      ),
    [rows.gasUsed, rows.gasLimit, rows.gasSplit]
  );

  const transactionsSeries = useMemo(
    () =>
      buildStatSeries(
        rows.transactions,
        r => ({
          avg: r.avg_txn_per_block ?? 0,
          movingAvg: r.moving_avg_txn_per_block,
          median: r.p50_txn_per_block,
          p05: r.p05_txn_per_block,
          p95: r.p95_txn_per_block,
          lowerBand: r.lower_band_txn_per_block,
          upperBand: r.upper_band_txn_per_block,
          min: r.min_txn_per_block,
          max: r.max_txn_per_block,
        }),
        'txn',
        [
          {
            series: {
              name: 'Cumulative',
              color: hexToRgba(DATA_COLORS.slate, 0.6),
              lineWidth: 1.5,
              yAxisIndex: 1,
              group: 'Statistics',
            },
            value: t => Number(rows.transactions.byTime.get(t)?.cumulative_transactions ?? 0),
          },
        ]
      ),
    [rows.transactions]
  );

  const receiptSeries = useMemo(
    () =>
      buildStatSeries(
        rows.receiptSize,
        r => ({
          avg: r.avg_receipt_bytes_per_block ?? 0,
          movingAvg: r.moving_avg_receipt_bytes_per_block,
          median: r.p50_receipt_bytes_per_block,
          p05: r.p05_receipt_bytes_per_block,
          p95: r.p95_receipt_bytes_per_block,
          lowerBand: r.lower_band_receipt_bytes_per_block,
          upperBand: r.upper_band_receipt_bytes_per_block,
          min: r.min_receipt_bytes_per_block,
          max: r.max_receipt_bytes_per_block,
        }),
        'receipt'
      ),
    [rows.receiptSize]
  );

  const stateSetSeries = useMemo(() => buildStateSetSeries(rows.gasSplit), [rows.gasSplit]);
  // Blocks have a gas split from Glamsterdam on; a range before it has rows but nothing to draw
  const hasSplitBlocks = [...rows.gasSplit.byTime.values()].some(row => splitBlocks(row) > 0);
  const splitWarning = useMemo(() => {
    const activation = glamsterdamActivation(currentNetwork);
    return activation && splitGapWarning(rows.gasSplit, activation.timestamp, isDaily ? 'day' : 'hour');
  }, [currentNetwork, rows.gasSplit, isDaily]);
  const failureSeries = useMemo(() => buildFailureSeries(rows.failures), [rows.failures]);
  const waitSeries = useMemo(() => buildWaitSeries(rows.mempool), [rows.mempool]);
  const signallingSeries = useMemo(() => buildSignallingSeries(rows.signalling), [rows.signalling]);

  // ==========================================================================
  // Tooltips
  // ==========================================================================

  /** Tooltip for the bucket under the cursor, or nothing when the chart has no row there */
  const tooltip = useCallback(
    <T,>(byTime: Map<number, T>, sections: (row: T, t: number) => TooltipSection[]) =>
      (params: unknown): string => {
        const t = tooltipTime(params);
        const row = t === null ? undefined : byTime.get(t);
        if (t === null || !row) return '';
        return buildTooltipHtml(formatBucket(t, isDaily), sections(row, t));
      },
    [isDaily]
  );

  const tpsTooltip = useMemo(
    () =>
      tooltip(rows.tps.byTime, r =>
        statTooltipSections(
          {
            avg: periodTps(r),
            movingAvg: r.moving_avg_tps,
            median: r.p50_tps,
            p05: r.p05_tps,
            p95: r.p95_tps,
            lowerBand: r.lower_band_tps,
            upperBand: r.upper_band_tps,
            min: r.min_tps,
            max: r.max_tps,
          },
          v => v.toFixed(2)
        )
      ),
    [tooltip, rows.tps]
  );

  const opsTooltip = useMemo(
    () => tooltip(rows.opcodeOps.byTime, r => statTooltipSections(opcodeOpsStats(r), formatCompact)),
    [tooltip, rows.opcodeOps]
  );

  const gasTooltip = useMemo(
    () =>
      tooltip(rows.gasUsed.byTime, (r, t) => {
        const limit = rows.gasLimit.byTime.get(t)?.max_gas_limit;
        const split = rows.gasSplit.byTime.get(t);
        const execution = gasPerSplitBlock(split, 'execution_gas_used');
        const state = gasPerSplitBlock(split, 'state_gas_used');
        return statTooltipSections(gasUsedStats(r), formatCompact, [
          {
            color: hexToRgba(DATA_COLORS.slate, 0.6),
            label: 'Cumulative',
            value: formatCumulativeGas(r.cumulative_gas_used ?? 0),
          },
          ...(limit !== undefined
            ? [{ color: DATA_COLORS.red, label: 'Gas Limit', value: formatCompact(limit), style: 'dashed' as const }]
            : []),
          ...(execution !== null && state !== null
            ? [
                { color: DATA_COLORS.blue, label: 'Execution gas', value: formatCompact(execution) },
                { color: DATA_COLORS.orange, label: 'State gas', value: formatCompact(state) },
              ]
            : []),
        ]);
      }),
    [tooltip, rows.gasUsed, rows.gasLimit, rows.gasSplit]
  );

  const transactionsTooltip = useMemo(
    () =>
      tooltip(rows.transactions.byTime, r =>
        statTooltipSections(
          {
            avg: r.avg_txn_per_block ?? 0,
            movingAvg: r.moving_avg_txn_per_block,
            median: r.p50_txn_per_block,
            p05: r.p05_txn_per_block,
            p95: r.p95_txn_per_block,
            lowerBand: r.lower_band_txn_per_block,
            upperBand: r.upper_band_txn_per_block,
            min: r.min_txn_per_block,
            max: r.max_txn_per_block,
          },
          v => v.toLocaleString(),
          [
            {
              color: hexToRgba(DATA_COLORS.slate, 0.6),
              label: 'Cumulative',
              value: formatBigNum(r.cumulative_transactions),
            },
            {
              color: hexToRgba(DATA_COLORS.slate, 0.6),
              label: 'Period Total',
              value: formatBigNum(r.total_transactions),
            },
          ]
        )
      ),
    [tooltip, rows.transactions]
  );

  const receiptTooltip = useMemo(
    () =>
      tooltip(rows.receiptSize.byTime, r =>
        statTooltipSections(
          {
            avg: r.avg_receipt_bytes_per_block ?? 0,
            movingAvg: r.moving_avg_receipt_bytes_per_block,
            median: r.p50_receipt_bytes_per_block,
            p05: r.p05_receipt_bytes_per_block,
            p95: r.p95_receipt_bytes_per_block,
            lowerBand: r.lower_band_receipt_bytes_per_block,
            upperBand: r.upper_band_receipt_bytes_per_block,
            min: r.min_receipt_bytes_per_block,
            max: r.max_receipt_bytes_per_block,
          },
          v => formatBytesDecimal(v, 1)
        )
      ),
    [tooltip, rows.receiptSize]
  );

  const stateSetTooltip = useMemo(
    () =>
      tooltip(rows.gasSplit.byTime, r =>
        splitBlocks(r)
          ? [
              {
                title: 'Share of blocks',
                items: [
                  {
                    color: DATA_COLORS.orange,
                    label: 'State gas set gas used',
                    value: formatShare((r.state_bottleneck_block_count ?? 0) / splitBlocks(r), 1),
                  },
                ],
              },
            ]
          : []
      ),
    [tooltip, rows.gasSplit]
  );

  const failureTooltip = useCallback(
    (params: unknown): string => {
      const t = tooltipTime(params);
      const row = t === null ? undefined : rows.failures.byTime.get(t);
      if (t === null || !row) return '';
      return buildTooltipHtml(formatBucket(t, failuresAreDaily), [
        {
          title: 'Share of transactions',
          items: [
            {
              color: DATA_COLORS.red,
              label: 'Failed',
              value: formatShare((row.failed_count ?? 0) / (row.transaction_count || 1), 2),
            },
            {
              color: DATA_COLORS.amber,
              label: 'Out of gas',
              value: formatShare((row.out_of_gas_count ?? 0) / (row.transaction_count || 1), 2),
            },
          ],
        },
      ]);
    },
    [rows.failures, failuresAreDaily]
  );

  const waitTooltip = useMemo(
    () =>
      tooltip(rows.mempool.byTime, r => [
        {
          title: 'First seen to included',
          items: [
            { color: DATA_COLORS.emerald, label: 'Median', value: formatSeconds(r.wait_ms_p50) },
            {
              color: DATA_COLORS.purple,
              label: '90th percentile',
              value: formatSeconds(r.wait_ms_p90),
              style: 'dashed',
            },
          ],
        },
        {
          title: 'After 7 days',
          items: [
            {
              color: DATA_COLORS.red,
              label: 'Not included',
              value: r.observed_count ? formatShare((r.unincluded_count ?? 0) / r.observed_count, 2) : '-',
            },
          ],
        },
      ]),
    [tooltip, rows.mempool]
  );

  const signallingTooltip = useCallback(
    (params: unknown): string => {
      const t = tooltipTime(params);
      if (t === null || !rows.signalling.byTime.has(t)) return '';
      type TooltipParam = { value?: [number, number | null]; seriesName?: string };
      const byName = new Map<string, number>();
      for (const p of (Array.isArray(params) ? params : [params]) as TooltipParam[]) {
        if (p.seriesName) byName.set(p.seriesName, p.value?.[1] ?? 0);
      }
      const sections: TooltipSection[] = [
        {
          title: 'Gas Limits',
          items: [...GAS_BANDS].reverse().map(band => ({
            color: band.color,
            label: band.label,
            value: `${(byName.get(band.label) ?? 0).toFixed(1)}%`,
            style: 'area' as const,
          })),
        },
      ];
      if (byName.has('Relay Registered Validators')) {
        sections.push({
          title: 'Total',
          items: [
            {
              color: DATA_COLORS.purple,
              label: 'Relay Registered Validators',
              value: formatCompact(byName.get('Relay Registered Validators') ?? 0),
            },
          ],
        });
      }
      return buildTooltipHtml(formatBucket(t, isDaily), sections);
    },
    [rows.signalling, isDaily]
  );

  // ==========================================================================
  // Render
  // ==========================================================================

  const period = isDaily ? 'UTC day' : 'hour';
  const movingAvgWindow = isDaily ? '7 days' : '6 hours';
  const signallingSubtitle = [
    isDaily
      ? 'MEV-relay-registered validators only, each at the highest gas limit it registered in the 7 days ending that day, rounded up to 1M.'
      : 'MEV-relay-registered validators only, each at the highest gas limit it registered that UTC day or the 7 days before, rounded up to 1M.',
    signallingEnd && `Data ends ${signallingEnd}.`,
  ]
    .filter(Boolean)
    .join(' ');

  /** Props every chart on the page shares, so they read as one stack on one time axis */
  const shared = (inModal: boolean): Omit<MultiLineChartProps, 'series' | 'xAxis'> => ({
    height: inModal ? 600 : 240,
    showLegend: true,
    legendPosition: 'top',
    enableDataZoom: true,
    showDataZoomSlider: inModal,
    endLabels: false,
    grid: inModal ? undefined : CHART_GRID,
    markLines: showAnnotations ? forkMarkLines : [],
    syncGroup: inModal ? undefined : 'execution-overview',
  });

  const hasRows = (r: { byTime: Map<number, unknown> }): boolean => r.byTime.size > 0;

  return (
    <Container>
      <Header title="Execution Overview" />

      {/* Time Period Selector */}
      <div className="mb-6 flex flex-wrap items-center gap-6">
        <SegmentedControl
          options={TIME_PERIOD_OPTIONS}
          value={timePeriod}
          onChange={value => navigate({ search: prev => ({ ...prev, t: value }), replace: true, resetScroll: false })}
          ariaLabel="Time window"
        />

        {/* Annotations Toggle */}
        <div className="flex items-center gap-2">
          <span className="text-sm text-muted">Forks</span>
          <Toggle checked={showAnnotations} onChange={setShowAnnotations} size="small" />
        </div>
      </div>

      {!data && !query.error && <ExecutionOverviewSkeleton />}

      {query.error && (
        <Card rounded className="p-6">
          <p className="text-danger">Failed to load data: {query.error.message}</p>
        </Card>
      )}

      {data && !Object.values(rows).some(hasRows) && (
        <Alert
          variant="info"
          title="No blocks in this range yet"
          description="Charts start once the network's first complete hour has been recorded."
        />
      )}

      {data && xAxis && (
        <div
          className={clsx('flex flex-col gap-4 transition-opacity', query.isPlaceholderData && 'opacity-60')}
          aria-busy={query.isPlaceholderData}
        >
          {hasRows(rows.tps) && (
            <PopoutCard
              title="Transactions Per Second"
              subtitle={`Canonical blocks per ${period}. Average is transactions ÷ seconds; median and bands are over per-block TPS; moving average over ${movingAvgWindow}.`}
              anchorId="tps-chart"
              modalSize="full"
            >
              {({ inModal }) => (
                <MultiLineChart
                  {...shared(inModal)}
                  height={inModal ? 600 : 320}
                  series={tpsSeries}
                  xAxis={xAxis}
                  yAxis={{ name: 'TPS', min: 0 }}
                  tooltipFormatter={tpsTooltip}
                />
              )}
            </PopoutCard>
          )}

          {hasRows(rows.opcodeOps) && (
            <PopoutCard
              title="Opcodes Per Second"
              subtitle={`EVM opcodes executed in canonical blocks per ${period}. Average is opcodes ÷ seconds; median and bands are over per-block rates; moving average over ${movingAvgWindow}.${mostBlocksEmptyOrFull(rows.opcodeOps, opcodeOpsStats) ? MEDIAN_JUMPS : ''}`}
              anchorId="ops-chart"
              modalSize="full"
            >
              {({ inModal }) => (
                <MultiLineChart
                  {...shared(inModal)}
                  series={opsSeries}
                  xAxis={xAxis}
                  yAxis={{ name: 'Ops/s', min: 0, formatter: formatCompact }}
                  tooltipFormatter={opsTooltip}
                />
              )}
            </PopoutCard>
          )}

          {splitWarning && <Alert variant="warning" {...splitWarning} />}

          {hasRows(rows.gasUsed) && (
            <PopoutCard
              title="Gas Used Per Block"
              subtitle={`Canonical blocks per ${period}. Average, median and bands are over blocks; moving average over ${movingAvgWindow}.${hasRows(rows.gasSplit) ? ' Execution and state gas are averages, and gas used is the larger of the two in each block.' : ''}${mostBlocksEmptyOrFull(rows.gasUsed, gasUsedStats) ? MEDIAN_JUMPS : ''}`}
              anchorId="gas-chart"
              modalSize="full"
            >
              {({ inModal }) => (
                <MultiLineChart
                  {...shared(inModal)}
                  series={gasSeries}
                  xAxis={xAxis}
                  yAxis={{ name: 'Gas', min: 0 }}
                  secondaryYAxis={{ name: 'Cumulative', min: 0, formatter: formatCumulativeAxis }}
                  tooltipFormatter={gasTooltip}
                />
              )}
            </PopoutCard>
          )}

          {hasSplitBlocks && (
            <PopoutCard
              title="Blocks Where State Gas Set Gas Used"
              subtitle={`Share of each ${period}'s blocks whose state gas was larger than their execution gas.`}
              anchorId="state-set"
              modalSize="full"
            >
              {({ inModal }) => (
                <MultiLineChart
                  {...shared(inModal)}
                  showLegend={false}
                  series={stateSetSeries}
                  xAxis={xAxis}
                  yAxis={{ name: '% of blocks', min: 0, formatter: v => `${v}%` }}
                  tooltipFormatter={stateSetTooltip}
                />
              )}
            </PopoutCard>
          )}

          {hasRows(rows.transactions) && (
            <PopoutCard
              title="Transactions Per Block"
              subtitle={`Canonical blocks per ${period}. Average, median and bands are over blocks; moving average over ${movingAvgWindow}.`}
              anchorId="transactions-chart"
              modalSize="full"
            >
              {({ inModal }) => (
                <MultiLineChart
                  {...shared(inModal)}
                  series={transactionsSeries}
                  xAxis={xAxis}
                  yAxis={{ name: 'Txn/Block', min: 0 }}
                  secondaryYAxis={{ name: 'Cumulative', min: 0, formatter: formatCumulativeAxis }}
                  tooltipFormatter={transactionsTooltip}
                />
              )}
            </PopoutCard>
          )}

          {hasRows(rows.failures) && (
            <PopoutCard
              title="Failed Transactions"
              subtitle={`Share of each ${failuresAreDaily ? 'UTC day' : 'hour'}'s transactions that failed, and those that ran out of gas.`}
              modalDescription="Out of gas is a failure that used at least 98% of the gas it could spend: the lower of its gas limit and EIP-7825's cap of 2^24. A failure inside a call with fixed gas counts only as failed."
              anchorId="failed-transactions"
              modalSize="full"
            >
              {({ inModal }) => (
                <MultiLineChart
                  {...shared(inModal)}
                  series={failureSeries}
                  xAxis={xAxis}
                  yAxis={{ name: '% of transactions', min: 0, formatter: v => `${v}%` }}
                  tooltipFormatter={failureTooltip}
                />
              )}
            </PopoutCard>
          )}

          {!hasRows(rows.mempool) && hasMempoolData && config.days !== null && config.days <= MEMPOOL_SETTLE_DAYS && (
            <Card rounded title="Time to Inclusion">
              <p className="text-sm text-muted">
                Counted once a transaction has had 7 days to land. Pick a longer range.
              </p>
            </Card>
          )}
          {hasRows(rows.mempool) && (
            <PopoutCard
              title="Time to Inclusion"
              subtitle="From a Xatu node first seeing a transaction in the public mempool to the slot that included it. Counted once it has had 7 days to land."
              modalDescription="Transactions replaced by another with the same nonce don't count as not included. Waits leave out transactions first seen after their slot started. The axis fits typical periods, so a rare long wait runs off the top; the tooltip has its value."
              anchorId="inclusion-time"
              modalSize="full"
            >
              {({ inModal }) => (
                <MultiLineChart
                  {...shared(inModal)}
                  series={waitSeries}
                  xAxis={xAxis}
                  yAxis={{ name: 'Seconds', min: 0, max: waitAxisMax(rows.mempool) }}
                  secondaryYAxis={{ name: 'Not included', min: 0, formatter: v => `${v}%` }}
                  tooltipFormatter={waitTooltip}
                />
              )}
            </PopoutCard>
          )}

          {hasRows(rows.receiptSize) && (
            <PopoutCard
              title="Receipt Size Per Block"
              subtitle={`Receipt bytes per canonical block, per ${period}. Average, median and bands are over blocks; moving average over ${movingAvgWindow}.`}
              anchorId="receipt-size-chart"
              modalSize="full"
            >
              {({ inModal }) => (
                <MultiLineChart
                  {...shared(inModal)}
                  series={receiptSeries}
                  xAxis={xAxis}
                  yAxis={{ name: 'Bytes', min: 0, formatter: v => formatBytesDecimal(v) }}
                  tooltipFormatter={receiptTooltip}
                />
              )}
            </PopoutCard>
          )}

          {!hasRows(rows.signalling) && signallingEnd && (
            <Card rounded title="Gas Limit Signalling">
              <p className="text-sm text-muted">Data ends {signallingEnd}.</p>
            </Card>
          )}
          {hasRows(rows.signalling) && (
            <PopoutCard
              title="Gas Limit Signalling"
              subtitle={signallingSubtitle}
              anchorId="gas-signalling-chart"
              modalSize="full"
            >
              {({ inModal }) => (
                <MultiLineChart
                  {...shared(inModal)}
                  series={signallingSeries}
                  xAxis={xAxis}
                  yAxis={{ name: 'Share (%)', min: 0, max: 100 }}
                  secondaryYAxis={{ name: 'Validators', min: 0, formatter: formatCompact }}
                  tooltipFormatter={signallingTooltip}
                />
              )}
            </PopoutCard>
          )}
        </div>
      )}
    </Container>
  );
}
