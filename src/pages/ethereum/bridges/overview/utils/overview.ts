import type {
  FctBridgeContractChange,
  FctBridgeEscrowBalanceDaily,
  FctBridgeProofDaily,
  FctBridgeWithdrawalDaily,
} from '@/api/types.gen';
import type { BridgeChain } from '@/pages/ethereum/bridges/constants';
import { shiftDay } from '@/utils/glamsterdam';
import {
  ethHeldByDay,
  lastChange,
  latestByChain,
  latestDay,
  proofCadence,
  sharedChains,
  sharedCustodian,
  type ProofCadence,
} from '@/pages/ethereum/bridges/utils/bridges';

export interface ChainSummary {
  chain: BridgeChain;
  /** ETH held at the end of the latest day, or undefined when another chain's contracts hold it or there's no row */
  ethHeld?: number;
  /** ETH held `days` before the latest day by the chains whose ETH the chain's contracts hold now */
  ethHeldBefore?: number;
  /** The chain whose contracts hold this chain's ETH */
  heldWith?: string;
  cadence: ProofCadence[];
  /** Median seconds from proof to finalization over the 30 days to the latest day */
  medianToFinalize?: number;
  /** Unix seconds of the latest contract change */
  lastChange?: number;
}

/**
 * One summary per chain over the last `days`: ETH its bridge holds on the latest day and its change, its proof
 * cadence, its median time from proof to finalization and its latest contract change. When chains moved into a shared
 * contract during the window, the earlier balance sums every chain it now holds, so the move isn't read as a change.
 */
export function chainSummaries({
  chains,
  escrow,
  proofs,
  proofDays,
  withdrawals,
  changes,
  days,
  nowSeconds,
}: {
  chains: readonly BridgeChain[];
  escrow: FctBridgeEscrowBalanceDaily[];
  proofs: FctBridgeProofDaily[];
  /** Days the proof table has written in the window */
  proofDays: string[];
  withdrawals: FctBridgeWithdrawalDaily[];
  changes: FctBridgeContractChange[];
  days: number;
  nowSeconds: number;
}): ChainSummary[] {
  const held = ethHeldByDay(escrow);
  const day = latestDay(escrow);
  const before = day ? shiftDay(day, -days) : undefined;
  const latestWithdrawals = latestByChain(withdrawals);
  return chains.map(chain => {
    const ethHeld = day ? held.get(day)?.get(chain) : undefined;
    const heldThen = before ? held.get(before) : undefined;
    const covered = day ? [chain, ...sharedChains(escrow, chain, day)] : [chain];
    const earlier = covered.map(id => heldThen?.get(id)).filter((eth): eth is number => eth !== undefined);
    return {
      chain,
      ethHeld,
      ethHeldBefore: earlier.length ? earlier.reduce((sum, eth) => sum + eth, 0) : undefined,
      heldWith: ethHeld === undefined && day ? sharedCustodian(escrow, chain, day) : undefined,
      cadence: proofCadence(proofs, chain, proofDays, nowSeconds),
      medianToFinalize: latestWithdrawals.get(chain)?.p50_proof_to_finalization_seconds_30d ?? undefined,
      lastChange: lastChange(changes, chain),
    };
  });
}
