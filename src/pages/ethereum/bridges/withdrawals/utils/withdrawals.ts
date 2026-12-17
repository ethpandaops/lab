import type { FctBridgeWithdrawalDaily, FctOpWithdrawal } from '@/api/types.gen';
import type { BadgeColor } from '@/components/Elements/Badge';

/** Whether a chain proves withdrawals on Ethereum before finalizing them: its daily rows count proofs */
export const hasProofStep = (rows: FctBridgeWithdrawalDaily[], chain: string): boolean =>
  rows.some(row => row.chain === chain && row.proven_count !== null && row.proven_count !== undefined);

/** What completing a withdrawal is called on a chain: finalized on OP Stack, executed on Arbitrum, paid out on Lighter */
export function completedName(chain: string): string {
  if (chain === 'lighter') return 'Paid out';
  if (chain === 'arbitrum_one' || chain === 'robinhood_chain') return 'Executed';
  return 'Finalized';
}

/**
 * Whether Waiting on their owner lists withdrawals that need a new proof. Off while `needs_reproof` flags every open
 * withdrawal of a chain that moved to a shared dispute game factory.
 */
export const SHOW_NEEDS_REPROOF = false;

/** Why an open withdrawal waits on its owner, with how the list shows it */
export const WAITING_STATES = {
  needs_reproof: { label: 'Needs a new proof', color: 'blue' },
  open_past_window: { label: 'Matured, not finalized', color: 'gray' },
} as const satisfies Record<string, { label: string; color: BadgeColor }>;

export type WaitingState = keyof typeof WAITING_STATES;

/** The state an open withdrawal waits in, if any: a new proof comes first, since it can't finalize without one */
export function waitingState(withdrawal: FctOpWithdrawal): WaitingState | undefined {
  if (withdrawal.finalized) return undefined;
  if (SHOW_NEEDS_REPROOF && withdrawal.needs_reproof) return 'needs_reproof';
  if (withdrawal.open_past_window) return 'open_past_window';
  return undefined;
}
