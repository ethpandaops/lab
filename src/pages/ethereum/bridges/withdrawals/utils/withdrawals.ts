import type { FctBridgeWithdrawalDaily, FctOpWithdrawal } from '@/api/types.gen';

/** Whether a chain proves withdrawals on Ethereum before finalizing them: its daily rows count proofs */
export const hasProofStep = (rows: FctBridgeWithdrawalDaily[], chain: string): boolean =>
  rows.some(row => row.chain === chain && row.proven_count !== null && row.proven_count !== undefined);

/** What completing a withdrawal is called on a chain: finalized on OP Stack, executed on Arbitrum, paid out on Lighter */
export function completedName(chain: string): string {
  if (chain === 'lighter') return 'Paid out';
  if (chain === 'arbitrum_one' || chain === 'robinhood_chain') return 'Executed';
  return 'Finalized';
}

export type ExceptionKind = 'not_sent' | 'hash_mismatch' | 'needs_reproof' | 'open_past_window';

/**
 * How Needs a look shows withdrawals proven with no matching L2 message: every one, only those whose dispute game has
 * resolved, or none, giving only how many there are
 */
export const NOT_SENT_LISTING: NotSentListing = 'count';

export type NotSentListing = 'all' | 'resolved' | 'count';

export interface WithdrawalException {
  kind: ExceptionKind;
  withdrawal: FctOpWithdrawal;
}

/** The name of each kind of exception, in the order the list shows them */
export const EXCEPTION_NAMES: Record<ExceptionKind, string> = {
  not_sent: 'No matching L2 message',
  hash_mismatch: 'Decoded data doesn’t re-hash',
  needs_reproof: 'Needs a new proof',
  open_past_window: 'Matured, not finalized',
};

/**
 * Open withdrawals last proven from `since` (unix seconds) on that fail a check: two L2 endpoints agree the L2 never
 * sent the message, Lab's decode of the proven data doesn't re-hash to the withdrawal, its latest proof used a contract
 * the chain no longer uses, or it matured and wasn't finalized. In that order, then oldest first.
 */
export function withdrawalExceptions(withdrawals: FctOpWithdrawal[], since: number): WithdrawalException[] {
  const exceptions: WithdrawalException[] = [];
  for (const withdrawal of withdrawals) {
    if (withdrawal.finalized || (withdrawal.last_proven_date_time ?? 0) < since) continue;
    if (withdrawal.l2_sent_confirmed_false) exceptions.push({ kind: 'not_sent', withdrawal });
    else if (withdrawal.hash_matches === false) exceptions.push({ kind: 'hash_mismatch', withdrawal });
    else if (withdrawal.needs_reproof) exceptions.push({ kind: 'needs_reproof', withdrawal });
    else if (withdrawal.open_past_window) exceptions.push({ kind: 'open_past_window', withdrawal });
  }
  const order = Object.keys(EXCEPTION_NAMES);
  return exceptions.sort(
    (a, b) =>
      order.indexOf(a.kind) - order.indexOf(b.kind) ||
      (a.withdrawal.last_proven_date_time ?? 0) - (b.withdrawal.last_proven_date_time ?? 0)
  );
}

const RESOLVED = new Set(['challenger_wins', 'defender_wins']);

/** The exceptions to list under `listing`, and how many no-matching-L2-message withdrawals it leaves out */
export function listedExceptions(
  exceptions: WithdrawalException[],
  listing: NotSentListing
): { rows: WithdrawalException[]; unlisted: number } {
  const listed = (exception: WithdrawalException): boolean =>
    exception.kind !== 'not_sent' ||
    listing === 'all' ||
    (listing === 'resolved' && RESOLVED.has(exception.withdrawal.latest_proof_dispute_game_status ?? ''));
  const rows = exceptions.filter(listed);
  return { rows, unlisted: exceptions.length - rows.length };
}
