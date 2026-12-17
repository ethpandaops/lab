import type { FctBridgeContractChange, FctBridgeEscrowBalanceDaily } from '@/api/types.gen';
import type { BridgeChain } from '@/pages/ethereum/bridges/constants';
import { shiftDay } from '@/utils/glamsterdam';
import { changeEvents, protocolEvents } from '@/pages/ethereum/bridges/changes/utils/changes';
import {
  ethHeldByDay,
  latestDay,
  proofCadence,
  sharedChains,
  sharedCustodian,
  type ChainProofs,
  type Claim,
  type FinalizationTimes,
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
  /** Other chains whose ETH this chain's contracts hold */
  holdsFor: string[];
  cadence: ProofCadence[];
  /** Median seconds from latest proof to finalization over the window */
  medianToFinalize?: number;
  /** Unix seconds of the latest contract change */
  lastChange?: number;
}

/**
 * One summary per chain: ETH its bridge holds on the latest day and its change over `days`, how often it proposed
 * state or posted batches, its median time from proof to finalized, and its latest contract change. When chains moved into a shared contract during the
 * window, the earlier balance sums every chain it now holds, so the move isn't read as a change.
 */
export function chainSummaries({
  chains,
  escrow,
  days,
  claims,
  batches,
  finalization,
  changes,
}: {
  chains: readonly BridgeChain[];
  escrow: FctBridgeEscrowBalanceDaily[];
  days: number;
  claims: Claim[];
  batches: ChainProofs[];
  finalization: FinalizationTimes[];
  changes: FctBridgeContractChange[];
}): ChainSummary[] {
  const held = ethHeldByDay(escrow);
  const day = latestDay(escrow);
  const before = day ? shiftDay(day, -days) : undefined;
  return chains.map(chain => {
    const ethHeld = day ? held.get(day)?.get(chain) : undefined;
    const heldThen = before ? held.get(before) : undefined;
    const holdsFor = day ? sharedChains(escrow, chain, day) : [];
    const covered = [chain, ...holdsFor];
    const earlier = covered.map(id => heldThen?.get(id)).filter((eth): eth is number => eth !== undefined);
    return {
      chain,
      ethHeld,
      ethHeldBefore: earlier.length ? earlier.reduce((sum, eth) => sum + eth, 0) : undefined,
      heldWith: ethHeld === undefined && day ? sharedCustodian(escrow, chain, day) : undefined,
      holdsFor,
      cadence: [
        ...proofCadence(claims, chain),
        ...batches
          .filter(batch => batch.chain === chain)
          .map(({ kind, averageGap, longestGap }) => ({ kind, averageGap, longestGap })),
      ],
      medianToFinalize: finalization.find(times => times.chain === chain)?.median ?? undefined,
      lastChange: protocolEvents(changeEvents(changes, chain))[0]?.time,
    };
  });
}
