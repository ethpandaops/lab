import type { FctExecutionTransactionsDaily, FctTransactionOutOfGasByAddressDaily } from '@/api/types.gen';

/** One day's failures across every recipient, against all of the day's transactions */
export interface FailureDay {
  day: string;
  /** Every canonical transaction that day; null when the day has no transaction count */
  transactions: number | null;
  failed: number;
  outOfGas: number;
  /** Failed transactions sent with a gas limit of exactly 21,000 */
  failed21k: number;
}

/**
 * Each day's failed and out-of-gas transactions summed over the recipients that had one, which covers every failure,
 * beside the day's transaction count
 */
export function failureDays(
  rows: FctTransactionOutOfGasByAddressDaily[],
  totals: FctExecutionTransactionsDaily[],
  days: string[]
): FailureDay[] {
  const byDay = new Map<string, FailureDay>(
    days.map(day => [day, { day, transactions: null, failed: 0, outOfGas: 0, failed21k: 0 }])
  );
  for (const total of totals) {
    const entry = byDay.get(total.day_start_date ?? '');
    if (entry) entry.transactions = total.total_transactions ?? null;
  }
  for (const row of rows) {
    const entry = byDay.get(row.day_start_date ?? '');
    if (!entry) continue;
    entry.failed += row.failed_count ?? 0;
    entry.outOfGas += row.out_of_gas_count ?? 0;
    entry.failed21k += row.gas_limit_21000_failed_count ?? 0;
  }
  return [...byDay.values()];
}

/** `part` as a percent of `whole` to two decimals; null without a whole */
export const ratePercent = (part: number, whole: number | null): number | null =>
  whole ? Number(((part / whole) * 100).toFixed(2)) : null;

/** A recipient's failures over the range; before and after leave out the fork day, which straddles the fork */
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
