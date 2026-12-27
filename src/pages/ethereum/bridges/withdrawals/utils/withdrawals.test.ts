import { describe, expect, it } from 'vitest';

import { isRejected, rejectedState, waitingState } from './withdrawals';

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

describe('isRejected and rejectedState', () => {
  it('say that a rejected claim paid nothing, and leave out paid and undecided ones', () => {
    const rejected = { finalized: false, latest_proof_dispute_game_status: 'challenger_wins' };
    expect(isRejected(rejected)).toBe(true);
    expect(isRejected({ ...rejected, finalized: true })).toBe(false);
    expect(isRejected({ finalized: false, latest_proof_dispute_game_status: 'in_progress' })).toBe(false);
    expect(isRejected({ finalized: false })).toBe(false);
    expect(rejectedState({ ...rejected, proof_count: 1 }).label).toBe('Rejected, nothing paid out');
    expect(rejectedState({ ...rejected, proof_count: 2 }).label).toBe('Latest claim rejected, nothing paid out');
  });
});
