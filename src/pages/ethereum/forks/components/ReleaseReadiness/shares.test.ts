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
  it('is about 5 points for a third of 335 blocks, and less for more blocks', () => {
    expect(chancePoints({ updated: 107, old: 87, unknown: 141 })).toBe(5);
    expect(chancePoints({ updated: 214, old: 174, unknown: 282 })).toBe(4);
  });

  it.each([
    ['none', { updated: 0, old: 335, unknown: 0 }],
    ['all', { updated: 335, old: 0, unknown: 0 }],
    ['one of ten', { updated: 1, old: 9, unknown: 0 }],
    ['nine of ten', { updated: 9, old: 1, unknown: 0 }],
  ])('claims no margin for %s, where it would be ±0 or run past the ends', (_, counts) => {
    expect(chancePoints(counts)).toBeUndefined();
  });
});
