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
 * New state the day's state gas paid for, at that day's rate for a year, in GiB: the state bytes per block with a
 * gas split, over all `dayBlocks` of the day. Null without a block with a split.
 */
export function pricedGrowthGib(row: FctExecutionGasDimensionDaily | undefined, dayBlocks: number): number | null {
  const blocks = splitBlocks(row);
  if (!blocks || row?.state_bytes === undefined) return null;
  return Number((((row.state_bytes / blocks) * dayBlocks * 365) / GIB).toFixed(1));
}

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
