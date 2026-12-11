import type {
  FctTransactionFailureDaily,
  FctTransactionFailureHourly,
  FctTransactionOutOfGasByAddressDaily,
} from '@/api/types.gen';
import type { RecipientsWindow, RepricingWindow } from '@/pages/ethereum/execution/repricing/constants';
import { percentOf, rowBucket, shiftDay, spanDays, type DaySpan } from '@/utils/glamsterdam';

/**
 * The recipients table's default window for the chart's: the fork week with the fork week, else the last 7 days, since
 * a month of one row per recipient a day is tens of thousands of rows on mainnet
 */
export const recipientsWindowFor = (window: RepricingWindow): RecipientsWindow => (window === 'fork' ? 'fork' : '7d');

/** One day's or hour's failure rates in percent, null on one without a row or without transactions */
export interface FailureRates {
  failed: number | null;
  outOfGas: number | null;
  /** Of the transactions sent with a gas limit of exactly 21,000 */
  failed21k: number | null;
}

/**
 * Each day's or hour's failed and out-of-gas share of all transactions, and the share of 21,000-gas transactions
 * that failed
 */
export function failureRates(
  rows: (FctTransactionFailureDaily | FctTransactionFailureHourly)[],
  days: string[]
): FailureRates[] {
  const byDay = new Map(rows.map(r => [rowBucket(r), r]));
  return days.map(day => {
    const row = byDay.get(day);
    return {
      failed: percentOf(row?.failed_count, row?.transaction_count),
      outOfGas: percentOf(row?.out_of_gas_count, row?.transaction_count),
      failed21k: percentOf(row?.gas_limit_21000_failed_count, row?.gas_limit_21000_count),
    };
  });
}

/** A recipient's failures over the window */
export interface FailingRecipient {
  address: string;
  failed: number;
  outOfGas: number;
  failed21k: number;
  /** Out-of-gas failures a day on the days before and after the fork day; null without a fork in the window */
  outOfGasPerDayBefore: number | null;
  outOfGasPerDayAfter: number | null;
  /** The daily after minus the daily before */
  addedPerDay: number | null;
}

/** How many of a window's days fall before and after the fork day, which is left out of both */
export interface ForkSides {
  day: string;
  before: number;
  after: number;
}

/** The fork's sides in a window, or null when the window has no day on one side */
export function forkSides(span: DaySpan, forkDay: string): ForkSides | null {
  if (forkDay < span.from || forkDay > span.to) return null;
  const before = forkDay > span.from ? spanDays({ from: span.from, to: shiftDay(forkDay, -1) }).length : 0;
  const after = forkDay < span.to ? spanDays({ from: shiftDay(forkDay, 1), to: span.to }).length : 0;
  return before && after ? { day: forkDay, before, after } : null;
}

/**
 * Every recipient's failures over the rows' days. With the fork's sides, the out-of-gas failures on each side are
 * averaged over that side's days, so sides of different lengths compare, and recipients rank by the daily increase;
 * without them, by out-of-gas failures.
 */
export function failingRecipients(
  rows: FctTransactionOutOfGasByAddressDaily[],
  sides: ForkSides | null
): FailingRecipient[] {
  const byAddress = new Map<string, FailingRecipient & { before: number; after: number }>();
  for (const row of rows) {
    const address = row.to_address ?? '';
    const entry = byAddress.get(address) ?? {
      address,
      failed: 0,
      outOfGas: 0,
      failed21k: 0,
      before: 0,
      after: 0,
      outOfGasPerDayBefore: null,
      outOfGasPerDayAfter: null,
      addedPerDay: null,
    };
    const outOfGas = row.out_of_gas_count ?? 0;
    const day = row.day_start_date ?? '';
    entry.failed += row.failed_count ?? 0;
    entry.outOfGas += outOfGas;
    entry.failed21k += row.gas_limit_21000_failed_count ?? 0;
    if (sides && day < sides.day) entry.before += outOfGas;
    if (sides && day > sides.day) entry.after += outOfGas;
    byAddress.set(address, entry);
  }
  const recipients = [...byAddress.values()].map(({ before, after, ...r }) => {
    if (!sides) return r;
    const perDayBefore = before / sides.before;
    const perDayAfter = after / sides.after;
    return {
      ...r,
      outOfGasPerDayBefore: perDayBefore,
      outOfGasPerDayAfter: perDayAfter,
      addedPerDay: perDayAfter - perDayBefore,
    };
  });
  return recipients.sort((a, b) => (b.addedPerDay ?? 0) - (a.addedPerDay ?? 0) || b.outOfGas - a.outOfGas);
}
