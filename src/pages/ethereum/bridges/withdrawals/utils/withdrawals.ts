import type { FctBridgeWithdrawalDaily, FctOpWithdrawal } from '@/api/types.gen';
import type { BadgeColor } from '@/components/Elements/Badge';

/** Whether a chain proves withdrawals on Ethereum before finalizing them: its daily rows count proofs */
export const hasProofStep = (rows: FctBridgeWithdrawalDaily[], chain: string): boolean =>
  rows.some(row => row.chain === chain && row.proven_count !== null && row.proven_count !== undefined);

/** Why an open withdrawal waits on its owner, with how the list shows it */
export const WAITING_STATES = {
  needs_reproof: { label: 'Needs a new proof', color: 'blue' },
  open_past_window: { label: 'Matured, not paid out', color: 'gray' },
  not_checked: { label: 'Rejected, not checked yet', color: 'gray' },
} as const satisfies Record<string, { label: string; color: BadgeColor }>;

export type WaitingState = keyof typeof WAITING_STATES;

/** Whether Ethereum rejected the latest claim of a withdrawal: its dispute game went to the challenger */
export const isRejected = (withdrawal: FctOpWithdrawal): boolean =>
  !withdrawal.finalized && withdrawal.latest_proof_dispute_game_status === 'challenger_wins';

/** How the list shows a rejected claim. Another proof of the same withdrawal can still stand when there are several */
export const rejectedState = (withdrawal: FctOpWithdrawal): { label: string; color: BadgeColor } => ({
  label: (withdrawal.proof_count ?? 1) > 1 ? 'Latest claim rejected, nothing paid out' : 'Rejected, nothing paid out',
  color: 'gray',
});

/**
 * The state an open withdrawal waits in, if any: a new proof comes first, since it can't finalize without one. A
 * rejected claim only waits for one if the rollup sent the withdrawal, which may not be checked yet
 */
export function waitingState(withdrawal: FctOpWithdrawal): WaitingState | undefined {
  if (withdrawal.finalized) return undefined;
  if (withdrawal.needs_reproof)
    return isRejected(withdrawal) && typeof withdrawal.l2_sent !== 'boolean' ? 'not_checked' : 'needs_reproof';
  if (withdrawal.open_past_window) return 'open_past_window';
  return undefined;
}
