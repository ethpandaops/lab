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

/** The bridge contract on Ethereum that takes each OP Stack chain's claims */
const OP_PORTALS: Record<string, string> = {
  base: '0x49048044d57e1c92a77f79988d21fa8faf74e97e',
  op_mainnet: '0xbeb5fc579115071764c7423a4f12edde41f106ed',
  unichain: '0x0bd48f6b86a26d3a217d0fa6ffe2b491b956a7a2',
};

/** Whether the latest claim of a withdrawal was rejected while somebody else claimed it too */
export const claimedByOthers = (withdrawal: FctOpWithdrawal): boolean =>
  isRejected(withdrawal) && (withdrawal.proof_submitters?.length ?? 0) > 1;

/**
 * `withdrawals`, showing the claim that still stands on those whose latest one was rejected: a won one first, since it
 * can pay out soonest. The bridge keeps the latest claim of each person, and other bridges' claims don't count.
 */
export function settleClaims(
  withdrawals: FctOpWithdrawal[],
  proofs: IntOpWithdrawalProof[],
  games: FctOpDisputeGame[]
): FctOpWithdrawal[] {
  const statuses = new Map(games.map(game => [game.game_address, game.status]));
  const statusOf = (proof: IntOpWithdrawalProof): string =>
    statuses.get(proof.dispute_game_address ?? undefined) ?? 'in_progress';
  const oldestFirst = [...proofs].sort(
    (a, b) => (a.block_number ?? 0) - (b.block_number ?? 0) || (a.log_index ?? 0) - (b.log_index ?? 0)
  );
  return withdrawals.map(withdrawal => {
    if (!claimedByOthers(withdrawal)) return withdrawal;
    const claims = oldestFirst.filter(proof => proof.withdrawal_hash === withdrawal.withdrawal_hash);
    const latest = new Map(
      claims
        .filter(proof => proof.portal === OP_PORTALS[withdrawal.chain ?? ''])
        .map(proof => [proof.proof_submitter ?? proof.caller, proof])
    );
    const standing = [...latest.values()].filter(proof => statusOf(proof) !== 'challenger_wins');
    const claim = standing.find(proof => statusOf(proof) === 'defender_wins') ?? standing[0];
    return claim
      ? {
          ...withdrawal,
          latest_proof_dispute_game_status: statusOf(claim),
          last_proven_date_time: claim.block_date_time,
          last_proof_transaction_hash: claim.transaction_hash,
        }
      : withdrawal;
  });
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
