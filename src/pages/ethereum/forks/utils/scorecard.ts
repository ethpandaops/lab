import type {
  FctAttestationVoteCorrectnessByClientDaily,
  FctBlobCountDaily,
  FctBlockAccessListDaily,
  FctBlockFirstSeenBySlotInEpochDaily,
  FctBlockProposalByClientDaily,
  FctBlockProposalStatusDaily,
  FctBuilderPerformanceDaily,
  FctContractDeploymentSizeDaily,
  FctExecutionBlockSizeDaily,
  FctExecutionGasDimensionDaily,
  FctExecutionGasLimitDaily,
  FctExecutionGasUsedDaily,
  FctExecutionTransactionsDaily,
  FctSlotPayloadOutcomeBySlotInEpochDaily,
  FctTransactionFailureDaily,
} from '@/api/types.gen';
import { formatShare } from '@/utils';
import {
  firstForkDay,
  lastCompleteDays,
  shiftDay,
  spanDays,
  splitBlocks,
  type DaySpan,
  type GlamsterdamActivation,
} from '@/utils/glamsterdam';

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
export function scorecardSpans(activation: GlamsterdamActivation, nowMs: number): ScorecardSpans {
  const latest = lastCompleteDays(SCORECARD_DAYS, undefined, nowMs);
  const afterEnd = shiftDay(activation.day, SCORECARD_DAYS);
  return {
    before: { from: shiftDay(activation.day, -SCORECARD_DAYS), to: shiftDay(activation.day, -1) },
    after: { from: firstForkDay(activation), to: afterEnd < latest.to ? afterEnd : latest.to },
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
  gasLimit: FctExecutionGasLimitDaily[];
  transactions: FctExecutionTransactionsDaily[];
  proposalStatus: FctBlockProposalStatusDaily[];
  outcomes: FctSlotPayloadOutcomeBySlotInEpochDaily[];
  votes: FctAttestationVoteCorrectnessByClientDaily[];
  firstSeen: FctBlockFirstSeenBySlotInEpochDaily[];
  blobs: FctBlobCountDaily[];
  blockSize: FctExecutionBlockSizeDaily[];
  proposals: FctBlockProposalByClientDaily[];
  builders: FctBuilderPerformanceDaily[];
  accessLists: FctBlockAccessListDaily[];
  gasDimensions: FctExecutionGasDimensionDaily[];
  contractSizes: FctContractDeploymentSizeDaily[];
  failures: FctTransactionFailureDaily[];
}

/** The table behind each list, for checking which ones have rows on a network */
export const SCORECARD_TABLES: Record<keyof ScorecardRows, string> = {
  gasUsed: 'fct_execution_gas_used_daily',
  gasLimit: 'fct_execution_gas_limit_daily',
  transactions: 'fct_execution_transactions_daily',
  proposalStatus: 'fct_block_proposal_status_daily',
  outcomes: 'fct_slot_payload_outcome_by_slot_in_epoch_daily',
  votes: 'fct_attestation_vote_correctness_by_client_daily',
  firstSeen: 'fct_block_first_seen_by_slot_in_epoch_daily',
  blobs: 'fct_blob_count_daily',
  blockSize: 'fct_execution_block_size_daily',
  proposals: 'fct_block_proposal_by_client_daily',
  builders: 'fct_builder_performance_daily',
  accessLists: 'fct_block_access_list_daily',
  gasDimensions: 'fct_execution_gas_dimension_daily',
  contractSizes: 'fct_contract_deployment_size_daily',
  failures: 'fct_transaction_failure_daily',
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

/** A status's share of the span's slots */
const statusShare = (status: string) => (rows: ScorecardRows, span: DaySpan) =>
  ratio(
    rows.proposalStatus,
    span,
    r => (r.status === status ? r.slot_count : 0),
    r => r.slot_count
  );

/** The page that explains a measure */
type ScorecardLink =
  | '/ethereum/consensus/epoch-boundary'
  | '/ethereum/consensus/builders'
  | '/ethereum/execution/overview'
  | '/ethereum/execution/block-access-lists';

/** One row of the scorecard: how to read it from the rows of the tables it needs */
export interface ScorecardMetric {
  id: string;
  label: string;
  /** What the measure counts, or what changed about it at the fork */
  note?: string;
  /** Whether the measure has a value before the fork; one that the fork introduced reads "n/a" the week before */
  existsBeforeFork: boolean;
  link?: ScorecardLink;
  sources: (keyof ScorecardRows)[];
  value: (rows: ScorecardRows, span: DaySpan) => number | null;
  format: (value: number) => string;
}

/**
 * The first day a table has rows, when the fetched rows show it: their earliest day, provided the day before it was
 * fetched too and came back empty. Null when the rows are empty or start on the first fetched day of a span, as the
 * table may have rows before it.
 */
function firstDataDay(rows: { day_start_date?: string }[], days: string[]): string | null {
  const first = rows.reduce<string | null>(
    (min, r) => (r.day_start_date && (min === null || r.day_start_date < min) ? r.day_start_date : min),
    null
  );
  return first !== null && days.includes(shiftDay(first, -1)) ? first : null;
}

/**
 * For a measure whose tables have no rows in `span`, the first day they all have rows, read from the rows fetched for
 * `days`; null when the fetched rows don't show it or the tables do have rows in the span.
 */
export function metricDataStart(
  metric: ScorecardMetric,
  rows: ScorecardRows,
  span: DaySpan,
  days: string[]
): string | null {
  const empty = metric.sources.filter(source => within<{ day_start_date?: string }>(rows[source], span).length === 0);
  const starts = empty.map(source => firstDataDay(rows[source], days));
  if (starts.length === 0) return null;
  return starts.reduce((latest, start) => (latest === null || start === null ? null : start > latest ? start : latest));
}

const percent = (value: number): string => `${(value * 100).toFixed(1)}%`;
const fixed = (digits: number) => (value: number) => value.toFixed(digits);

const GAS_USED_NOTE = 'Counts the larger of execution and state gas after the fork, without refunds';

export const SCORECARD_METRICS: ScorecardMetric[] = [
  {
    id: 'gas-used',
    label: 'Gas used per block',
    note: GAS_USED_NOTE,
    existsBeforeFork: true,
    link: '/ethereum/execution/overview',
    sources: ['gasUsed'],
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
    id: 'gas-limit',
    label: 'Gas limit',
    existsBeforeFork: true,
    sources: ['gasLimit'],
    value: (rows, span) =>
      ratio(
        rows.gasLimit,
        span,
        r => r.total_gas_limit,
        r => r.block_count
      ),
    format: value => `${(value / 1e6).toFixed(1)}M`,
  },
  {
    id: 'gas-fill',
    label: 'Gas used of the limit',
    note: GAS_USED_NOTE,
    existsBeforeFork: true,
    link: '/ethereum/execution/overview',
    sources: ['gasUsed', 'gasLimit'],
    value: (rows, span) => {
      const limit = sum(within(rows.gasLimit, span), r => r.total_gas_limit);
      return limit ? sum(within(rows.gasUsed, span), r => r.total_gas_used) / limit : null;
    },
    format: percent,
  },
  {
    id: 'transactions',
    label: 'Transactions per block',
    existsBeforeFork: true,
    sources: ['transactions'],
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
    id: 'out-of-gas',
    label: 'Transactions out of gas',
    existsBeforeFork: true,
    link: '/ethereum/execution/overview',
    sources: ['failures'],
    value: (rows, span) =>
      ratio(
        rows.failures,
        span,
        r => r.out_of_gas_count,
        r => r.transaction_count
      ),
    format: value => formatShare(value, 2),
  },
  {
    id: 'failed-21000',
    label: '21,000-gas transactions that failed',
    note: "After the fork, 21,000 gas doesn't cover creating the account it pays, or paying a delegated one",
    existsBeforeFork: true,
    sources: ['failures'],
    value: (rows, span) =>
      ratio(
        rows.failures,
        span,
        r => r.gas_limit_21000_failed_count,
        r => r.gas_limit_21000_count
      ),
    format: value => formatShare(value, 2),
  },
  {
    id: 'block-size',
    label: 'Block size',
    existsBeforeFork: true,
    sources: ['blockSize'],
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
    existsBeforeFork: true,
    sources: ['blobs'],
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
    note: 'No block seen',
    existsBeforeFork: true,
    sources: ['proposalStatus'],
    value: statusShare('missed'),
    format: percent,
  },
  {
    id: 'failed',
    label: 'Orphaned or empty slots',
    note: 'A block was seen, but it was orphaned or landed without its payload',
    existsBeforeFork: true,
    link: '/ethereum/consensus/epoch-boundary',
    sources: ['outcomes'],
    value: (rows, span) =>
      ratio(
        rows.outcomes,
        span,
        r => (r.orphaned_block_count ?? 0) + (r.empty_payload_count ?? 0),
        r => r.slot_count
      ),
    format: value => formatShare(value, 2),
  },
  {
    id: 'orphaned',
    label: 'Orphaned slots',
    existsBeforeFork: true,
    sources: ['proposalStatus'],
    value: statusShare('orphaned'),
    format: value => formatShare(value, 2),
  },
  {
    id: 'empty-slots',
    label: 'Empty blocks',
    note: "Slots whose block landed without its payload (EIP-7732's Empty)",
    existsBeforeFork: false,
    link: '/ethereum/consensus/builders',
    sources: ['builders', 'proposalStatus'],
    value: (rows, span) => {
      const builders = within(rows.builders, span);
      const slots = sum(within(rows.proposalStatus, span), r => r.slot_count);
      return builders.length && slots ? sum(builders, r => r.withheld_count) / slots : null;
    },
    format: value => formatShare(value, 2),
  },
  {
    id: 'head-votes',
    label: 'Votes for the right head',
    note: 'Of votes included on chain',
    existsBeforeFork: true,
    sources: ['votes'],
    value: (rows, span) =>
      ratio(
        rows.votes,
        span,
        r => r.head_correct_count,
        r => r.attested_count
      ),
    format: percent,
  },
  {
    id: 'first-seen',
    label: 'Block first seen, 90th percentile',
    note: "Average of each day's, at slots 2–31 of the epoch",
    existsBeforeFork: true,
    link: '/ethereum/consensus/epoch-boundary',
    sources: ['firstSeen'],
    value: (rows, span) => {
      const blocks = rows.firstSeen.filter(r => r.proposal_status === 'canonical' && r.slot_in_epoch_group === '2-31');
      return ratio(
        blocks,
        span,
        r => (r.first_seen_p90_ms ?? 0) * (r.block_count ?? 0),
        r => r.block_count
      );
    },
    format: value => `${(value / 1000).toFixed(2)} s`,
  },
  {
    id: 'self-built',
    label: 'Self-built blocks',
    note: "Before the fork, blocks no relay Lab tracks delivered; after it, blocks with no external builder's bid",
    existsBeforeFork: true,
    link: '/ethereum/consensus/builders',
    sources: ['proposals'],
    value: (rows, span) => {
      const external = ratio(
        rows.proposals,
        span,
        r => (r.layer === 'consensus' ? r.mev_block_count : 0),
        r => (r.layer === 'consensus' ? r.block_count : 0)
      );
      return external === null ? null : 1 - external;
    },
    format: percent,
  },
  {
    id: 'state-gas',
    label: 'State gas of target',
    note: 'Average state gas per block over the gas target, half the limit; can exceed 100%',
    existsBeforeFork: false,
    link: '/ethereum/execution/overview',
    sources: ['gasDimensions'],
    value: (rows, span) =>
      ratio(rows.gasDimensions, span, r => (r.avg_state_target_utilisation ?? 0) * splitBlocks(r), splitBlocks),
    format: percent,
  },
  {
    id: 'speedup',
    label: 'Speedup ceiling',
    note: "One ÷ the median block's largest-transaction share of execution gas",
    existsBeforeFork: false,
    link: '/ethereum/execution/block-access-lists',
    sources: ['accessLists'],
    value: (rows, span) =>
      ratio(
        rows.accessLists,
        span,
        r => (r.p50_critical_path_share ? r.block_count : 0),
        r => (r.p50_critical_path_share ?? 0) * (r.block_count ?? 0)
      ),
    format: value => `${value.toFixed(1)}×`,
  },
  {
    id: 'large-contracts',
    label: 'Contracts over 24 KiB, per day',
    note: 'EIP-7954 raised the limit from 24 KiB to 64 KiB',
    existsBeforeFork: true,
    sources: ['contractSizes'],
    // The table has a row only for a day with a deployment, so the average is over every day of the span
    value: (rows, span) => {
      const days = within(rows.contractSizes, span);
      return days.length ? sum(days, r => r.above_24kib_count) / spanDays(span).length : null;
    },
    format: value => (value === 0 ? '0' : value.toFixed(value < 10 ? 1 : 0)),
  },
];
