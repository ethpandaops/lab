import type { FctBridgeWithdrawalDaily, FctOpWithdrawal } from '@/api/types.gen';
import type { BridgeChain } from '@/pages/ethereum/bridges/constants';
import { hasProofStep, latestByChain } from '@/pages/ethereum/bridges/utils/bridges';

export interface ChainWithdrawals {
  chain: BridgeChain;
  /** Withdrawals first proven over the window; undefined for chains with no proof step on Ethereum */
  proven?: number;
  /** Withdrawals finalized, or executed for chains with no proof step, over the window */
  finalized: number;
  /** Of the withdrawals last proven over the window: those still open, open past the chain's window, and needing a new proof */
  open?: number;
  pastWindow?: number;
  reproving?: number;
  /** Seconds from proof to finalization over the 30 days to the latest day */
  median?: number;
  p90?: number;
}

/**
 * One row per chain with daily rows. A chain proves withdrawals on Ethereum before finalizing them when its rows count
 * proofs; the others have only finalized counts. Each row has proven and finalized over `daily`'s days, the open withdrawals among `recent`
 * (those last proven in the window), and the 30-day median and p90 time to finalize as of the latest day.
 */
export function chainWithdrawals(
  chains: readonly BridgeChain[],
  daily: FctBridgeWithdrawalDaily[],
  recent: FctOpWithdrawal[]
): ChainWithdrawals[] {
  const latest = latestByChain(daily);
  return chains
    .filter(chain => latest.has(chain))
    .map(chain => {
      const rows = daily.filter(row => row.chain === chain);
      const open = recent.filter(row => row.chain === chain && !row.finalized);
      const proofStep = hasProofStep(rows, chain);
      return {
        chain,
        proven: proofStep ? rows.reduce((sum, row) => sum + (row.proven_count ?? 0), 0) : undefined,
        finalized: rows.reduce((sum, row) => sum + (row.finalized_count ?? 0), 0),
        open: proofStep ? open.length : undefined,
        pastWindow: proofStep ? open.filter(row => row.open_past_window).length : undefined,
        reproving: proofStep ? open.filter(row => row.needs_reproof).length : undefined,
        median: latest.get(chain)?.p50_proof_to_finalization_seconds_30d ?? undefined,
        p90: latest.get(chain)?.p90_proof_to_finalization_seconds_30d ?? undefined,
      };
    });
}

export type ExceptionKind = 'not_sent' | 'hash_mismatch' | 'past_window';

export interface WithdrawalException {
  kind: ExceptionKind;
  withdrawal: FctOpWithdrawal;
}

/** The name of each kind of exception, in the order the list shows them */
export const EXCEPTION_NAMES: Record<ExceptionKind, string> = {
  not_sent: 'No matching L2 message',
  hash_mismatch: 'Proof does not match its hash',
  past_window: 'Matured, not finalized',
};

/**
 * Open withdrawals that need a look, most serious first: proven with no matching message on L2, proven with data that
 * doesn't hash to the withdrawal, then past the chain's proof maturity delay and not finalized. A withdrawal waiting for a new proof after its
 * dispute game factory was retired is left out; the table counts those apart.
 */
export function withdrawalExceptions(recent: FctOpWithdrawal[]): WithdrawalException[] {
  const exceptions: WithdrawalException[] = [];
  for (const withdrawal of recent) {
    if (withdrawal.finalized) continue;
    const kind: ExceptionKind | null = withdrawal.l2_sent_confirmed_false
      ? 'not_sent'
      : withdrawal.hash_matches === false
        ? 'hash_mismatch'
        : withdrawal.open_past_window
          ? 'past_window'
          : null;
    if (kind) exceptions.push({ kind, withdrawal });
  }
  const order = Object.keys(EXCEPTION_NAMES);
  return exceptions.sort(
    (a, b) =>
      order.indexOf(a.kind) - order.indexOf(b.kind) ||
      (a.withdrawal.last_proven_date_time ?? 0) - (b.withdrawal.last_proven_date_time ?? 0)
  );
}
