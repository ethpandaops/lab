import { describe, expect, it } from 'vitest';

import type { FctArbitrumAssertion, FctOpDisputeGame } from '@/api/types.gen';

import { contestedClaims } from './proofs';

describe('contestedClaims', () => {
  it('keeps games with a move and assertions with a rival or a rejection, newest first', () => {
    const games: FctOpDisputeGame[] = [
      {
        chain: 'op_mainnet',
        shared_with: ['unichain'],
        game_address: '0xmoved',
        created_date_time: 30,
        move_count: 2,
        status: 'in_progress',
      },
      { chain: 'base', game_address: '0xquiet', created_date_time: 40, move_count: 0, status: 'defender_wins' },
    ];
    const assertions: FctArbitrumAssertion[] = [
      { chain: 'arbitrum_one', assertion_hash: '0xrival', block_date_time: 10, sibling_count: 1, status: 'confirmed' },
      {
        chain: 'robinhood_chain',
        assertion_hash: '0xrejected',
        block_date_time: 20,
        sibling_count: 0,
        status: 'rejected',
      },
      { chain: 'arbitrum_one', assertion_hash: '0xplain', block_date_time: 50, sibling_count: 0, status: 'confirmed' },
    ];
    expect(contestedClaims(games, assertions, undefined).map(c => c.address)).toEqual([
      '0xmoved',
      '0xrejected',
      '0xrival',
    ]);
    expect(contestedClaims(games, assertions, 'unichain').map(c => c.address)).toEqual(['0xmoved']);
  });
});
