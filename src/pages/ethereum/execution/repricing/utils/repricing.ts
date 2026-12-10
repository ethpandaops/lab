import type { FctTransactionFailureDaily, FctTransactionOutOfGasByAddressDaily } from '@/api/types.gen';

/** `part` as a percent of `whole` to two decimals; null without a whole */
export const ratePercent = (part: number | undefined, whole: number | undefined): number | null =>
  whole ? Number((((part ?? 0) / whole) * 100).toFixed(2)) : null;

/** One day's failure rates in percent, null on a day without a row or without transactions */
export interface FailureRates {
  failed: number | null;
  outOfGas: number | null;
  /** Of the transactions sent with a gas limit of exactly 21,000 */
  failed21k: number | null;
}

/** Each day's failed and out-of-gas share of all transactions, and the share of 21,000-gas transactions that failed */
export function failureRates(rows: FctTransactionFailureDaily[], days: string[]): FailureRates[] {
  const byDay = new Map(rows.map(r => [r.day_start_date ?? '', r]));
  return days.map(day => {
    const row = byDay.get(day);
    return {
      failed: ratePercent(row?.failed_count, row?.transaction_count),
      outOfGas: ratePercent(row?.out_of_gas_count, row?.transaction_count),
      failed21k: ratePercent(row?.gas_limit_21000_failed_count, row?.gas_limit_21000_count),
    };
  });
}

/** A recipient's failures over the window; before and after leave out the fork day, which straddles the fork */
export interface FailingRecipient {
  address: string;
  failed: number;
  outOfGas: number;
  failed21k: number;
  outOfGasBefore: number;
  outOfGasAfter: number;
  /** Out-of-gas failures after the fork minus those before */
  added: number;
}

/**
 * Every recipient's failures over the rows' days. With a fork day, ranked by out-of-gas failures added after it;
 * without one, by out-of-gas failures.
 */
export function failingRecipients(
  rows: FctTransactionOutOfGasByAddressDaily[],
  forkDay: string | null
): FailingRecipient[] {
  const byAddress = new Map<string, FailingRecipient>();
  for (const row of rows) {
    const address = row.to_address ?? '';
    const entry = byAddress.get(address) ?? {
      address,
      failed: 0,
      outOfGas: 0,
      failed21k: 0,
      outOfGasBefore: 0,
      outOfGasAfter: 0,
      added: 0,
    };
    const outOfGas = row.out_of_gas_count ?? 0;
    const day = row.day_start_date ?? '';
    entry.failed += row.failed_count ?? 0;
    entry.outOfGas += outOfGas;
    entry.failed21k += row.gas_limit_21000_failed_count ?? 0;
    if (forkDay && day < forkDay) entry.outOfGasBefore += outOfGas;
    if (forkDay && day > forkDay) entry.outOfGasAfter += outOfGas;
    byAddress.set(address, entry);
  }
  const recipients = [...byAddress.values()].map(r => ({ ...r, added: r.outOfGasAfter - r.outOfGasBefore }));
  return recipients.sort((a, b) => (forkDay ? b.added - a.added : 0) || b.outOfGas - a.outOfGas);
}
