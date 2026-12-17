import type { FctOpWithdrawal } from '@/api/types.gen';

export type ExceptionKind = 'not_sent' | 'hash_mismatch' | 'needs_reproof' | 'past_window';

export interface WithdrawalException {
  kind: ExceptionKind;
  withdrawal: FctOpWithdrawal;
}

/** The name of each kind of exception, in the order the list shows them */
export const EXCEPTION_NAMES: Record<ExceptionKind, string> = {
  not_sent: 'No matching L2 message',
  hash_mismatch: 'Decoded data doesn’t re-hash',
  needs_reproof: 'Needs a new proof',
  past_window: 'Ready, not finalized',
};

/**
 * Open withdrawals last proven from `since` (unix seconds) on that fail a check: two L2 endpoints agree the L2 never
 * sent the message, Lab's decode of the proven data doesn't re-hash to the withdrawal, its latest proof used a contract
 * the chain no longer uses, or it could have been finalized and wasn't. In that order, then oldest first.
 */
export function withdrawalExceptions(withdrawals: FctOpWithdrawal[], since: number): WithdrawalException[] {
  const exceptions: WithdrawalException[] = [];
  for (const withdrawal of withdrawals) {
    if (withdrawal.finalized || (withdrawal.last_proven_date_time ?? 0) < since) continue;
    if (withdrawal.l2_sent_confirmed_false) exceptions.push({ kind: 'not_sent', withdrawal });
    else if (withdrawal.hash_matches === false) exceptions.push({ kind: 'hash_mismatch', withdrawal });
    else if (withdrawal.needs_reproof) exceptions.push({ kind: 'needs_reproof', withdrawal });
    else if (withdrawal.open_past_window) exceptions.push({ kind: 'past_window', withdrawal });
  }
  const order = Object.keys(EXCEPTION_NAMES);
  return exceptions.sort(
    (a, b) =>
      order.indexOf(a.kind) - order.indexOf(b.kind) ||
      (a.withdrawal.last_proven_date_time ?? 0) - (b.withdrawal.last_proven_date_time ?? 0)
  );
}
