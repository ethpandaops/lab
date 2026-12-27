import type {
  FctBridgeWithdrawalDaily,
  FctOpDisputeGame,
  FctOpWithdrawal,
  IntOpWithdrawalProof,
} from '@/api/types.gen';
import type { BadgeColor } from '@/components/Elements/Badge';

/** Whether a chain proves withdrawals on Ethereum before finalizing them: its daily rows count proofs */
export const hasProofStep = (rows: FctBridgeWithdrawalDaily[], chain: string): boolean =>
  rows.some(row => row.chain === chain && row.proven_count !== null && row.proven_count !== undefined);

/** Why an open withdrawal waits on its owner, with how the list shows it */
export const WAITING_STATES = {
  needs_reproof: { label: 'Needs a new proof', color: 'blue' },
  open_past_window: { label: 'Matured, not paid out', color: 'gray' },
  not_checked: { label: 'Not checked yet', color: 'gray' },
} as const satisfies Record<string, { label: string; color: BadgeColor }>;

export type WaitingState = keyof typeof WAITING_STATES;

/** Whether Ethereum rejected the latest claim of a withdrawal: its dispute game went to the challenger */
export const isRejected = (withdrawal: FctOpWithdrawal): boolean =>
  !withdrawal.finalized && withdrawal.latest_proof_dispute_game_status === 'challenger_wins';

/** How the list shows a rejected claim */
export const REJECTED_STATE = { label: 'Rejected, nothing paid out', color: 'gray' } as const satisfies {
  label: string;
  color: BadgeColor;
};

/** Whether the latest claim of a withdrawal was rejected while somebody else claimed it too */
export const claimedByOthers = (withdrawal: FctOpWithdrawal): boolean =>
  isRejected(withdrawal) && (withdrawal.proof_submitters?.length ?? 0) > 1;

/**
 * The status of the game behind a claim that wasn't rejected, for each withdrawal that has one: a won game first,
 * since it can pay out soonest. The bridge keeps the latest claim of each person.
 */
export function standingStatuses(proofs: IntOpWithdrawalProof[], games: FctOpDisputeGame[]): Record<string, string> {
  const statuses = new Map(games.map(game => [game.game_address, game.status]));
  const latest = new Map<string, IntOpWithdrawalProof>();
  const order = (a: IntOpWithdrawalProof, b: IntOpWithdrawalProof): number =>
    (a.block_number ?? 0) - (b.block_number ?? 0) || (a.log_index ?? 0) - (b.log_index ?? 0);
  for (const proof of [...proofs].sort(order))
    latest.set(`${proof.withdrawal_hash}-${proof.proof_submitter ?? proof.caller}`, proof);
  const standing: Record<string, string> = {};
  for (const { withdrawal_hash: hash = '', dispute_game_address: game } of latest.values()) {
    const status = statuses.get(game ?? undefined) ?? 'in_progress';
    if (status !== 'challenger_wins' && standing[hash] !== 'defender_wins') standing[hash] = status;
  }
  return standing;
}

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
