import type {
  FctBlobCountDaily,
  FctBlockAccessListDaily,
  FctBlockPayloadStatusDaily,
  FctBuilderPerformanceDaily,
  FctExecutionBlockSizeDaily,
  FctExecutionGasDimensionDaily,
  FctExecutionGasUsedDaily,
  FctExecutionTransactionsDaily,
  FctMissedSlotRateDaily,
} from '@/api/types.gen';
import { lastCompleteDays, shiftDay, spanDays, type DaySpan, type GlamsterdamActivation } from '@/utils/glamsterdam';

/** Days either side of the fork day that the scorecard compares */
const SCORECARD_DAYS = 7;

/** The scorecard's three columns: the week before the fork day, the week after it, and the last week */
export interface ScorecardSpans {
  before: DaySpan;
  after: DaySpan;
  latest: DaySpan;
}

export type ScorecardColumn = keyof ScorecardSpans;
export const SCORECARD_COLUMNS: ScorecardColumn[] = ['before', 'after', 'latest'];

/**
 * The weeks either side of the fork day, which straddles the fork, and the last 7 complete days. The week after is
 * cut short at yesterday when the fork is less than a week old.
 */
export function scorecardSpans(activation: GlamsterdamActivation, nowMs: number = Date.now()): ScorecardSpans {
  const latest = lastCompleteDays(SCORECARD_DAYS, undefined, nowMs);
  const afterEnd = shiftDay(activation.day, SCORECARD_DAYS);
  return {
    before: { from: shiftDay(activation.day, -SCORECARD_DAYS), to: shiftDay(activation.day, -1) },
    after: { from: shiftDay(activation.day, 1), to: afterEnd < latest.to ? afterEnd : latest.to },
    latest,
  };
}

/** Every day the three spans cover, for one `day_start_date_in_values` read per table */
export function scorecardDays(spans: ScorecardSpans): string[] {
  return [...new Set(SCORECARD_COLUMNS.flatMap(c => spanDays(spans[c])))].sort();
}

/** The daily rows a scorecard reads, one list per table */
export interface ScorecardRows {
  gasUsed: FctExecutionGasUsedDaily[];
  transactions: FctExecutionTransactionsDaily[];
  missedSlots: FctMissedSlotRateDaily[];
  blobs: FctBlobCountDaily[];
  blockSize: FctExecutionBlockSizeDaily[];
  payloadStatus: FctBlockPayloadStatusDaily[];
  builders: FctBuilderPerformanceDaily[];
  accessLists: FctBlockAccessListDaily[];
  gasDimensions: FctExecutionGasDimensionDaily[];
}

/** The table behind each list, for checking which ones have rows on a network */
export const SCORECARD_TABLES: Record<keyof ScorecardRows, string> = {
  gasUsed: 'fct_execution_gas_used_daily',
  transactions: 'fct_execution_transactions_daily',
  missedSlots: 'fct_missed_slot_rate_daily',
  blobs: 'fct_blob_count_daily',
  blockSize: 'fct_execution_block_size_daily',
  payloadStatus: 'fct_block_payload_status_daily',
  builders: 'fct_builder_performance_daily',
  accessLists: 'fct_block_access_list_daily',
  gasDimensions: 'fct_execution_gas_dimension_daily',
};

const within = <T extends { day_start_date?: string }>(rows: T[], span: DaySpan): T[] =>
  rows.filter(r => (r.day_start_date ?? '') >= span.from && (r.day_start_date ?? '') <= span.to);

const sum = <T>(rows: T[], f: (row: T) => number | undefined): number => rows.reduce((a, r) => a + (f(r) ?? 0), 0);

/** Σ part ÷ Σ whole over the span's rows; null when the span has no whole */
function ratio<T extends { day_start_date?: string }>(
  rows: T[],
  span: DaySpan,
  part: (row: T) => number | undefined,
  whole: (row: T) => number | undefined
): number | null {
  const inSpan = within(rows, span);
  const total = sum(inSpan, whole);
  return total ? sum(inSpan, part) / total : null;
}

/** One row of the scorecard: how to read it from the rows of one table */
export interface ScorecardMetric {
  id: string;
  label: string;
  /** What changed about the measure at the fork, when something did */
  note?: string;
  source: keyof ScorecardRows;
  value: (rows: ScorecardRows, span: DaySpan) => number | null;
  format: (value: number) => string;
}

/** The gas dimension rows' averages cover only blocks with a gas split */
const splitBlockCount = (row: FctExecutionGasDimensionDaily): number =>
  (row.block_count ?? 0) - (row.no_split_block_count ?? 0);

const percent = (value: number): string => `${(value * 100).toFixed(1)}%`;
const fixed = (digits: number) => (value: number) => value.toFixed(digits);

export const SCORECARD_METRICS: ScorecardMetric[] = [
  {
    id: 'gas-used',
    label: 'Gas used per block',
    note: 'Counts the larger of execution and state gas after the fork, without refunds',
    source: 'gasUsed',
    value: (rows, span) =>
      ratio(
        rows.gasUsed,
        span,
        r => r.total_gas_used,
        r => r.block_count
      ),
    format: value => `${(value / 1e6).toFixed(1)}M`,
  },
  {
    id: 'transactions',
    label: 'Transactions per block',
    source: 'transactions',
    value: (rows, span) =>
      ratio(
        rows.transactions,
        span,
        r => r.total_transactions,
        r => r.block_count
      ),
    format: fixed(0),
  },
  {
    id: 'block-size',
    label: 'Block size',
    source: 'blockSize',
    value: (rows, span) =>
      ratio(
        rows.blockSize,
        span,
        r => r.total_size,
        r => r.block_count
      ),
    format: value => `${(value / 1024).toFixed(0)} KiB`,
  },
  {
    id: 'blobs',
    label: 'Blobs per block',
    source: 'blobs',
    value: (rows, span) =>
      ratio(
        rows.blobs,
        span,
        r => r.total_blobs,
        r => r.block_count
      ),
    format: fixed(1),
  },
  {
    id: 'missed',
    label: 'Missed slots',
    source: 'missedSlots',
    value: (rows, span) =>
      ratio(
        rows.missedSlots,
        span,
        r => r.missed_count,
        r => r.slot_count
      ),
    format: percent,
  },
  {
    id: 'payload-delivered',
    label: 'Payloads delivered',
    source: 'payloadStatus',
    value: (rows, span) =>
      ratio(
        rows.payloadStatus,
        span,
        r => (r.status === 'delivered' ? r.slot_count : 0),
        r => r.slot_count
      ),
    format: percent,
  },
  {
    id: 'self-built',
    label: 'Self-built blocks',
    source: 'builders',
    value: (rows, span) =>
      ratio(
        rows.builders,
        span,
        r => (r.is_self_build ? r.blocks_won : 0),
        r => r.blocks_won
      ),
    format: percent,
  },
  {
    id: 'state-gas',
    label: 'State gas of target',
    source: 'gasDimensions',
    value: (rows, span) =>
      ratio(rows.gasDimensions, span, r => (r.avg_state_target_utilisation ?? 0) * splitBlockCount(r), splitBlockCount),
    format: percent,
  },
  {
    id: 'conflict-free',
    label: 'Conflict-free transactions',
    source: 'accessLists',
    value: (rows, span) =>
      ratio(
        rows.accessLists,
        span,
        r => (r.avg_independent_transaction_share ?? 0) * (r.block_count ?? 0),
        r => r.block_count
      ),
    format: percent,
  },
];
