import type { FctArbitrumAssertion, FctOpDisputeGame } from '@/api/types.gen';
import type { BridgeChain } from '@/pages/ethereum/bridges/constants';
import { coversChain } from '@/pages/ethereum/bridges/utils/bridges';

export interface ContestedClaim {
  chain: string;
  /** Other chains a shared factory's game secures */
  sharedWith: string[];
  kind: 'dispute_game' | 'assertion';
  /** Game address, or assertion hash */
  address: string;
  /** Transaction that made the assertion; games link to their own address */
  transactionHash?: string;
  /** Unix seconds */
  created: number;
  /** Moves posted against a game, or rival assertions with the same parent */
  challenges: number;
  status: string;
}

/** Dispute games with any move and assertions with a rival or a rejection, newest first */
export function contestedClaims(
  games: FctOpDisputeGame[],
  assertions: FctArbitrumAssertion[],
  chain: BridgeChain | undefined
): ContestedClaim[] {
  const claims: ContestedClaim[] = [
    ...games
      .filter(game => (game.move_count ?? 0) > 0 && coversChain(game, chain))
      .map(game => ({
        chain: game.chain ?? '',
        sharedWith: game.shared_with ?? [],
        kind: 'dispute_game' as const,
        address: game.game_address ?? '',
        created: game.created_date_time ?? 0,
        challenges: game.move_count ?? 0,
        status: game.status ?? '',
      })),
    ...assertions
      .filter(
        assertion =>
          ((assertion.sibling_count ?? 0) > 0 || assertion.status === 'rejected') && coversChain(assertion, chain)
      )
      .map(assertion => ({
        chain: assertion.chain ?? '',
        sharedWith: [],
        kind: 'assertion' as const,
        address: assertion.assertion_hash ?? '',
        transactionHash: assertion.transaction_hash,
        created: assertion.block_date_time ?? 0,
        challenges: assertion.sibling_count ?? 0,
        status: assertion.status ?? '',
      })),
  ];
  return claims.sort((a, b) => b.created - a.created);
}
