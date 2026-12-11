import type { FctExecutionGasDimensionDaily, FctExecutionStateSizeDaily } from '@/api/types.gen';
import { shiftDay } from '@/utils/glamsterdam';

import { BLOCKS_PER_YEAR, COST_PER_STATE_BYTE } from '@/pages/ethereum/execution/gas-dimensions/constants';

const GIB = 2 ** 30;

/** Blocks whose transactions reported a gas split, the blocks every other figure of a row covers */
export const splitBlocks = (row: FctExecutionGasDimensionDaily | undefined): number =>
  (row?.block_count ?? 0) - (row?.no_split_block_count ?? 0);

/** A target utilisation (1 being at the gas target) as a percent */
export const utilisationPercent = (value: number | undefined): number | null =>
  value === undefined ? null : Number((value * 100).toFixed(1));

/**
 * A day's gas used, the larger of execution and state gas in each block, as a percent of the gas target, half the
 * gas limit, over every block: the figure the base fee follows. Null without blocks or a gas limit.
 */
export const gasUsedPercent = (row: FctExecutionGasDimensionDaily | undefined): number | null => {
  const target = ((row?.block_count ?? 0) * (row?.avg_gas_limit ?? 0)) / 2;
  return target ? Number((((row?.gas_used ?? 0) / target) * 100).toFixed(1)) : null;
};

/** Blocks a day's gas split can't fully account for, summed over `rows` */
export interface SplitGaps {
  /** Blocks whose tracing node reported no split */
  noSplit: number;
  /** Blocks with a split for only some of their transactions */
  incomplete: number;
  /** Blocks whose larger dimension doesn't match the gas used in their header */
  unreconciled: number;
}

/** The blocks of `rows` without a full gas split, by why */
export const splitGaps = (rows: (FctExecutionGasDimensionDaily | undefined)[]): SplitGaps =>
  rows.reduce<SplitGaps>(
    (gaps, row) => ({
      noSplit: gaps.noSplit + (row?.no_split_block_count ?? 0),
      incomplete: gaps.incomplete + (row?.incomplete_split_block_count ?? 0),
      unreconciled: gaps.unreconciled + (row?.unreconciled_block_count ?? 0),
    }),
    { noSplit: 0, incomplete: 0, unreconciled: 0 }
  );

/** Gas in thousands (K), millions (M) or billions (G) to one decimal: 317415181590 is "317.4G" */
export function formatGasCompact(gas: number): string {
  if (gas >= 1e9) return `${(gas / 1e9).toFixed(1)}G`;
  if (gas >= 1e6) return `${(gas / 1e6).toFixed(1)}M`;
  if (gas >= 1e3) return `${(gas / 1e3).toFixed(1)}K`;
  return gas.toLocaleString('en-US');
}

/** `part` of `whole` as a whole percent, "<1%" for a tiny non-zero share; null without a whole */
export function shareLabel(part: number | undefined, whole: number | undefined): string | null {
  if (!whole) return null;
  const share = ((part ?? 0) / whole) * 100;
  return share > 0 && share < 1 ? '<1%' : `${Math.round(share)}%`;
}

/** New state the day's state gas paid for, at that day's rate for a year, in GiB; null without a gas split */
export const pricedGrowthGib = (row: FctExecutionGasDimensionDaily | undefined): number | null =>
  !splitBlocks(row) || row?.annualised_state_bytes === undefined
    ? null
    : Number((row.annualised_state_bytes / GIB).toFixed(1));

/**
 * The yearly state growth EIP-8037 prices for at a gas limit: state gas at its target, half the limit, in every block
 * of a year. EIP-8037 derives its cost per state byte so this is 120 GiB at a 150M gas limit.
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
