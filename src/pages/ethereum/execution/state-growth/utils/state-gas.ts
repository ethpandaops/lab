import type {
  FctExecutionGasDimensionDaily,
  FctExecutionGasDimensionHourly,
  FctExecutionStateSizeDaily,
} from '@/api/types.gen';
import { shiftDay, splitBlocks } from '@/utils/glamsterdam';

import { BLOCKS_PER_YEAR, COST_PER_STATE_BYTE } from '@/pages/ethereum/execution/state-growth/constants';

const GIB = 2 ** 30;

/** A day's or an hour's gas split */
export type GasDimensionRow = FctExecutionGasDimensionDaily | FctExecutionGasDimensionHourly;

const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });

/** Gas in the compact notation the chart axes use: 317415181590 is "317.4B" */
export const formatGasCompact = (gas: number): string => compact.format(gas);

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
