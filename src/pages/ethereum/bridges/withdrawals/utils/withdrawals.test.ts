import { describe, expect, it } from 'vitest';

import { SHOW_NEEDS_REPROOF, waitingState } from './withdrawals';

describe('waitingState', () => {
  it('puts a needed new proof before maturity, and leaves out finalized and unflagged withdrawals', () => {
    expect(waitingState({ finalized: false, open_past_window: true })).toBe('open_past_window');
    expect(waitingState({ finalized: false, needs_reproof: true, open_past_window: true })).toBe(
      SHOW_NEEDS_REPROOF ? 'needs_reproof' : 'open_past_window'
    );
    expect(waitingState({ finalized: false, needs_reproof: true })).toBe(
      SHOW_NEEDS_REPROOF ? 'needs_reproof' : undefined
    );
    expect(waitingState({ finalized: true, open_past_window: true })).toBeUndefined();
    expect(waitingState({ finalized: false })).toBeUndefined();
  });
});
