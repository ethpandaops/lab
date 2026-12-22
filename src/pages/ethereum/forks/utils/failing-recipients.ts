import type { FctTransactionOutOfGasByAddressDaily } from '@/api/types.gen';
import { shiftDay, spanDays, type DaySpan, type GlamsterdamActivation } from '@/utils/glamsterdam';

/** Days either side of the fork day the table compares */
const FORK_WINDOW_DAYS = 7;

/** The week either side of the fork day, cut short at `yesterday` */
export function forkWeek(activation: GlamsterdamActivation, yesterday: string): DaySpan {
  const end = shiftDay(activation.day, FORK_WINDOW_DAYS);
  return { from: shiftDay(activation.day, -FORK_WINDOW_DAYS), to: end < yesterday ? end : yesterday };
}

/**
 * The days the rows cover, which can start late or stop short of the fork week; null without a day on both sides of
 * the fork day
 */
export function recordedSpan(rows: FctTransactionOutOfGasByAddressDaily[], forkDay: string): DaySpan | null {
  const days = rows.map(row => row.day_start_date ?? '').sort();
  const from = days[0];
  const to = days.at(-1);
  return from && to && from < forkDay && to > forkDay ? { from, to } : null;
}

/** A recipient's failures over the fork week */
export interface FailingRecipient {
  address: string;
  failed: number;
  /** Out-of-gas failures a day on the days before and after the fork day */
  outOfGasPerDayBefore: number;
  outOfGasPerDayAfter: number;
  /** The daily after minus the daily before */
  addedPerDay: number;
}

/**
 * Every recipient's failures over the rows' days, ranked by the out-of-gas failures a day added since the fork. Each
 * side is averaged over its own days of `span`, so a cut-short week after the fork compares with the whole one
 * before; the fork day itself is in neither.
 */
export function failingRecipients(
  rows: FctTransactionOutOfGasByAddressDaily[],
  span: DaySpan,
  forkDay: string
): FailingRecipient[] {
  const daysBefore = spanDays({ from: span.from, to: shiftDay(forkDay, -1) }).length;
  const daysAfter = spanDays({ from: shiftDay(forkDay, 1), to: span.to }).length;
  const byAddress = new Map<string, { failed: number; outOfGas: number; before: number; after: number }>();
  for (const row of rows) {
    const address = row.to_address ?? '';
    const entry = byAddress.get(address) ?? { failed: 0, outOfGas: 0, before: 0, after: 0 };
    const outOfGas = row.out_of_gas_count ?? 0;
    const day = row.day_start_date ?? '';
    entry.failed += row.failed_count ?? 0;
    entry.outOfGas += outOfGas;
    if (day < forkDay) entry.before += outOfGas;
    if (day > forkDay) entry.after += outOfGas;
    byAddress.set(address, entry);
  }
  const perDay = (count: number, days: number): number => (days ? count / days : 0);
  return [...byAddress]
    .sort(([, a], [, b]) => b.outOfGas - a.outOfGas)
    .map(([address, { failed, before, after }]) => ({
      address,
      failed,
      outOfGasPerDayBefore: perDay(before, daysBefore),
      outOfGasPerDayAfter: perDay(after, daysAfter),
      addedPerDay: perDay(after, daysAfter) - perDay(before, daysBefore),
    }))
    .sort((a, b) => b.addedPerDay - a.addedPerDay);
}
