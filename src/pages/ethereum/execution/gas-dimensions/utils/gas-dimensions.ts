import type {
  FctExecutionGasDimensionDaily,
  FctExecutionGasDimensionHourly,
  FctExecutionStateSizeDaily,
} from '@/api/types.gen';
import { shiftDay } from '@/utils/glamsterdam';

import { BLOCKS_PER_YEAR, COST_PER_STATE_BYTE } from '@/pages/ethereum/execution/gas-dimensions/constants';

const GIB = 2 ** 30;

/** A day's or an hour's gas split */
export type GasDimensionRow = FctExecutionGasDimensionDaily | FctExecutionGasDimensionHourly;

/** Blocks whose transactions reported a gas split, the blocks every other figure of a row covers */
export const splitBlocks = (row: GasDimensionRow | undefined): number =>
  (row?.block_count ?? 0) - (row?.no_split_block_count ?? 0);

/** A target utilisation (1 being at the gas target) as a percent */
export const utilisationPercent = (value: number | undefined): number | null =>
  value === undefined ? null : Number((value * 100).toFixed(1));

/**
 * A day's or hour's gas used, the larger of execution and state gas in each block, as a percent of the gas target, half the
 * gas limit, over every block: the figure the base fee follows. Null without blocks or a gas limit.
 */
export const gasUsedPercent = (row: GasDimensionRow | undefined): number | null => {
  const target = ((row?.block_count ?? 0) * (row?.avg_gas_limit ?? 0)) / 2;
  return target ? Number((((row?.gas_used ?? 0) / target) * 100).toFixed(1)) : null;
};

/** Blocks a gas split can't fully account for, summed over `rows` */
export interface SplitGaps {
  /** Blocks whose tracing node reported no split */
  noSplit: number;
  /** Blocks with a split for only some of their transactions */
  incomplete: number;
  /** Blocks whose larger dimension doesn't match the gas used in their header */
  unreconciled: number;
}

/** The blocks of `rows` without a full gas split, by why */
export const splitGaps = (rows: (GasDimensionRow | undefined)[]): SplitGaps =>
  rows.reduce<SplitGaps>(
    (gaps, row) => ({
      noSplit: gaps.noSplit + (row?.no_split_block_count ?? 0),
      incomplete: gaps.incomplete + (row?.incomplete_split_block_count ?? 0),
      unreconciled: gaps.unreconciled + (row?.unreconciled_block_count ?? 0),
    }),
    { noSplit: 0, incomplete: 0, unreconciled: 0 }
  );

const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });

/** Gas in the compact notation the chart axes use: 317415181590 is "317.4B" */
export const formatGasCompact = (gas: number): string => compact.format(gas);

const blocks = (count: number): string => `${count.toLocaleString('en-US')} ${count === 1 ? 'block' : 'blocks'}`;

/** The alert title for blocks without a usable gas split, with the verb following the count */
export const splitGapsTitle = (count: number): string =>
  `${blocks(count)} in this range ${count === 1 ? "doesn't" : "don't"} have a usable gas split`;

/** What the blocks without a usable gas split are, as one sentence; null when every block has one */
export function splitGapsSentence(
  { noSplit, incomplete, unreconciled }: SplitGaps,
  period: 'day' | 'hour' = 'day'
): string | null {
  const parts = [
    noSplit && `${blocks(noSplit)} had no split from the tracing node`,
    incomplete && `${blocks(incomplete)} had a split for only some of their transactions`,
    unreconciled && `${blocks(unreconciled)} had a split whose larger dimension didn't match the block's gas used`,
  ].filter((part): part is string => !!part);
  if (!parts.length) return null;
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts[0];
  return `${list}. Execution and state figures leave out blocks without a split, so those ${period}s may be off.`;
}

/** New state the day's or hour's state gas paid for, at its rate for a year, in GiB; null without a gas split */
export const pricedGrowthGib = (row: GasDimensionRow | undefined): number | null =>
  !splitBlocks(row) || row?.annualised_state_bytes === undefined
    ? null
    : Number((row.annualised_state_bytes / GIB).toFixed(1));

/** EIP-8037's design target for state growth, which it derives its cost per state byte from at a 150M gas limit */
export const DESIGN_TARGET_GIB = 120;

/**
 * The yearly state growth EIP-8037's price lets through at a gas limit: state gas at the gas target, half the limit,
 * in every block of a year. EIP-8037 derives its cost per state byte so this is 120 GiB at a 150M gas limit.
 */
export const targetGrowthGib = (gasLimit: number | undefined): number | null =>
  gasLimit ? Number((((gasLimit / 2) * BLOCKS_PER_YEAR) / COST_PER_STATE_BYTE / GIB).toFixed(1)) : null;

const stateBytes = (size: FctExecutionStateSizeDaily | undefined): number | undefined =>
  size && (size.account_bytes ?? 0) + (size.storage_bytes ?? 0) + (size.contract_code_bytes ?? 0);

/**
 * How much the state grew each day, at that day's rate for a year, in GiB: the change in account, storage and code
 * bytes from the day before, the bytes EIP-8037 prices, leaving out trie nodes. Null for a day without both
 * snapshots.
 */
export function measuredGrowthGib(sizes: FctExecutionStateSizeDaily[], days: string[]): (number | null)[] {
  const byDay = new Map(sizes.map(s => [s.day_start_date ?? '', s]));
  return days.map(day => {
    const before = stateBytes(byDay.get(shiftDay(day, -1)));
    const after = stateBytes(byDay.get(day));
    if (before === undefined || after === undefined) return null;
    return Number((((after - before) * 365) / GIB).toFixed(1));
  });
}
