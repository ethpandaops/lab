import { describe, expect, it } from 'vitest';
import { chancePoints, wholeShare } from './shares';

describe('wholeShare', () => {
  it('rounds so that the shares add up to 100', () => {
    // 31.9%, 26.0% and 42.1% of 335 blocks
    const counts = { updated: 107, old: 87, unknown: 141 };
    expect([wholeShare(counts, 'updated'), wholeShare(counts, 'old'), wholeShare(counts, 'unknown')]).toEqual([
      '32%',
      '26%',
      '42%',
    ]);
  });

  it('never rounds a part away or a share up to all', () => {
    const counts = { updated: 997, old: 3, unknown: 0 };
    expect(wholeShare(counts, 'updated')).toBe('>99%');
    expect(wholeShare(counts, 'old')).toBe('<1%');
  });
});

describe('chancePoints', () => {
  it('is about 5 points for a third of 335 blocks, less for more blocks, and nothing for all or none', () => {
    expect(chancePoints({ updated: 107, old: 87, unknown: 141 })).toBeCloseTo(4.99, 1);
    expect(chancePoints({ updated: 214, old: 174, unknown: 282 })).toBeCloseTo(3.53, 1);
    expect(chancePoints({ updated: 0, old: 335, unknown: 0 })).toBe(0);
  });
});
