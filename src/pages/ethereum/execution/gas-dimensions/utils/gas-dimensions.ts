import type { FctExecutionGasDimensionDaily, FctExecutionStateSizeDaily } from '@/api/types.gen';

const GIB = 2 ** 30;

/** `part` as a percent of `whole`, to two decimals; null when `whole` is zero or missing */
export function percentOf(part: number | undefined, whole: number | undefined): number | null {
  return whole ? Number((((part ?? 0) / whole) * 100).toFixed(2)) : null;
}

/** A target utilisation (1 being at the gas target) as a percent */
export const utilisationPercent = (value: number | undefined): number | null =>
  value === undefined ? null : Number((value * 100).toFixed(1));

/** State the day's state gas paid for, at that day's rate for a year, in GiB */
export const pricedGrowthGib = (row: FctExecutionGasDimensionDaily | undefined): number | null =>
  row?.annualised_state_bytes === undefined ? null : Number((row.annualised_state_bytes / GIB).toFixed(1));

/**
 * How much the state grew each day, at that day's rate for a year, in GiB: the change in total state size from the
 * day before. Null for a day without both snapshots.
 */
export function measuredGrowthGib(sizes: FctExecutionStateSizeDaily[], days: string[]): (number | null)[] {
  const byDay = new Map(sizes.map(s => [s.day_start_date ?? '', s.total_bytes]));
  return days.map(day => {
    const previous = new Date(`${day}T00:00:00Z`);
    previous.setUTCDate(previous.getUTCDate() - 1);
    const before = byDay.get(previous.toISOString().slice(0, 10));
    const after = byDay.get(day);
    if (before === undefined || after === undefined) return null;
    return Number((((after - before) * 365) / GIB).toFixed(1));
  });
}
