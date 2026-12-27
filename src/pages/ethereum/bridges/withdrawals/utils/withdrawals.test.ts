import { describe, expect, it } from 'vitest';

import type { IntOpWithdrawalProof } from '@/api/types.gen';

import { isRejected, standingStatuses, waitingState } from './withdrawals';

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

describe('standingStatuses', () => {
  const games = [
    { game_address: '0xlost', status: 'challenger_wins' },
    { game_address: '0xwon', status: 'defender_wins' },
    { game_address: '0xopen', status: 'in_progress' },
  ];
  const proof = (hash: string, submitter: string, block: number, game: string): IntOpWithdrawalProof => ({
    withdrawal_hash: hash,
    proof_submitter: submitter,
    block_number: block,
    dispute_game_address: game,
  });

  it("finds a claim that stands behind somebody else's rejected one, a won one first", () => {
    expect(
      standingStatuses(
        [
          proof('0xall-lost', '0xa', 1, '0xlost'),
          proof('0xall-lost', '0xb', 2, '0xlost'),
          proof('0xone-open', '0xa', 1, '0xopen'),
          proof('0xone-open', '0xb', 2, '0xlost'),
          proof('0xone-won', '0xa', 1, '0xwon'),
          proof('0xone-won', '0xb', 2, '0xopen'),
          proof('0xone-won', '0xc', 3, '0xlost'),
          proof('0xgame-unknown', '0xa', 1, '0xnew'),
          proof('0xgame-unknown', '0xb', 2, '0xlost'),
        ],
        games
      )
    ).toEqual({ '0xone-open': 'in_progress', '0xone-won': 'defender_wins', '0xgame-unknown': 'in_progress' });
  });

  it("goes by each person's latest claim", () => {
    expect(standingStatuses([proof('0xw', '0xa', 2, '0xlost'), proof('0xw', '0xa', 1, '0xwon')], games)).toEqual({});
  });
});
