import { describe, expect, it } from 'vitest';

import { isRejected, settleClaims, waitingState } from './withdrawals';

describe('waitingState', () => {
  it('puts a needed new proof before maturity, and leaves out finalized and unflagged withdrawals', () => {
    expect(waitingState({ finalized: false, open_past_window: true })).toBe('open_past_window');
    expect(waitingState({ finalized: false, needs_reproof: true, open_past_window: true })).toBe('needs_reproof');
    expect(waitingState({ finalized: true, open_past_window: true })).toBeUndefined();
    expect(waitingState({ finalized: false })).toBeUndefined();
  });

  it('asks for a new proof of a rejected claim only once the rollup is known to have sent it', () => {
    const rejected = { needs_reproof: true, latest_proof_dispute_game_status: 'challenger_wins' };
    expect(waitingState({ ...rejected, l2_sent: null })).toBe('not_checked');
    expect(waitingState({ ...rejected, l2_sent: true })).toBe('needs_reproof');
    expect(waitingState({ needs_reproof: true, l2_sent: null })).toBe('needs_reproof');
  });
});

describe('isRejected', () => {
  it('leaves out paid and undecided claims', () => {
    const rejected = { finalized: false, latest_proof_dispute_game_status: 'challenger_wins' };
    expect(isRejected(rejected)).toBe(true);
    expect(isRejected({ ...rejected, finalized: true })).toBe(false);
    expect(isRejected({ finalized: false, latest_proof_dispute_game_status: 'in_progress' })).toBe(false);
    expect(isRejected({ finalized: false })).toBe(false);
  });
});

describe('settleClaims', () => {
  const OP_PORTAL = '0xbeb5fc579115071764c7423a4f12edde41f106ed';
  const games = [
    { game_address: '0xlost', status: 'challenger_wins' },
    { game_address: '0xwon', status: 'defender_wins' },
    { game_address: '0xopen', status: 'in_progress' },
  ];
  /** The status, day and transaction shown for a withdrawal claimed by [who, against which game, on which portal] */
  const shown = (...claims: [who: string | null, game: string, portal?: string][]): unknown[] => {
    const proofs = claims.map(([who, game, portal = OP_PORTAL], i) => ({
      withdrawal_hash: '0xw',
      proof_submitter: who,
      caller: who ?? `0xcaller${i}`,
      portal,
      block_number: 5 + i,
      log_index: 9 - i,
      block_date_time: 100 + i,
      transaction_hash: `0xtx${i}`,
      dispute_game_address: game,
    }));
    const last = proofs.map(proof => proof.portal).lastIndexOf(OP_PORTAL);
    const [row] = settleClaims(
      [
        {
          chain: 'op_mainnet',
          withdrawal_hash: '0xw',
          finalized: false,
          proof_submitters: ['0xa', '0xb'],
          latest_proof_dispute_game_status: 'challenger_wins',
          last_proven_date_time: 100 + last,
          last_proof_transaction_hash: `0xtx${last}`,
        },
      ],
      [...proofs].reverse(),
      games
    );
    return [row?.latest_proof_dispute_game_status, row?.last_proven_date_time, row?.last_proof_transaction_hash];
  };

  it("shows the claim that stands behind somebody else's rejected one, a won one first", () => {
    expect(shown(['0xa', '0xlost'], ['0xb', '0xlost'])).toEqual(['challenger_wins', 101, '0xtx1']);
    expect(shown(['0xa', '0xopen'], ['0xb', '0xlost'])).toEqual(['in_progress', 100, '0xtx0']);
    expect(shown(['0xa', '0xopen'], ['0xb', '0xwon'], ['0xc', '0xlost'])).toEqual(['defender_wins', 101, '0xtx1']);
    expect(shown(['0xa', '0xnew'], ['0xb', '0xlost'])).toEqual(['in_progress', 100, '0xtx0']);
  });

  it("goes by each person's latest claim, and by the caller when nobody else is named", () => {
    expect(shown(['0xa', '0xwon'], ['0xa', '0xlost'], ['0xb', '0xlost'])).toEqual(['challenger_wins', 102, '0xtx2']);
    expect(shown([null, '0xopen'], [null, '0xlost'])).toEqual(['in_progress', 100, '0xtx0']);
  });

  it("leaves out claims on another chain's bridge", () => {
    expect(shown(['0xa', '0xopen'], ['0xb', '0xlost'], ['0xa', '0xlost', '0xother'])).toEqual([
      'in_progress',
      100,
      '0xtx0',
    ]);
    expect(shown(['0xc', '0xopen', '0xother'], ['0xa', '0xlost'], ['0xb', '0xlost'])).toEqual([
      'challenger_wins',
      102,
      '0xtx2',
    ]);
  });
});
