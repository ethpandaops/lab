import { describe, expect, it } from 'vitest';

import { mergedByFork, positions, type MergeHistory, type Staker } from './merging';

const staker = (organisation: string, operator: string, more: Partial<Staker> = {}): Staker => ({
  organisation,
  operatorOrganisation: operator,
  smallEth: 9800,
  recentEth: 0,
  mergedEth: 0,
  ...more,
});
const nothing = { merging: [9], paused: [9], near: [9], untouched: [9] };
/** Shares merged by the first of `stakers` over many runs */
const shares = (stakers: Staker[], history: MergeHistory, days: number, pace = 1): number[] => {
  const merged = mergedByFork(stakers, history, days, pace);
  return Array.from({ length: 2000 }, (_, run) => merged(run, 0)[0] ?? 0);
};
const mean = (values: number[]): number => values.reduce((sum, v) => sum + v, 0) / values.length;

describe('positions', () => {
  it('tells apart who is merging, who stopped, who is next to others merging, and who did nothing', () => {
    expect(
      positions([
        staker('a', '1', { recentEth: 200, mergedEth: 200 }),
        staker('a', '2', { recentEth: 199, mergedEth: 200 }),
        staker('a', '3'),
        staker('b', '1', { mergedEth: 199 }),
      ])
    ).toEqual(['merging', 'paused', 'untouched', 'untouched']);
    expect(positions([staker('a', '1', { recentEth: 9800 }), staker('a', '2')])).toEqual(['merging', 'near']);
  });
});

describe('mergedByFork', () => {
  it('gives each staker what one in its position did, as often as it happened', () => {
    const history = [{ ...nothing, untouched: [3, 0.5] }];
    const merged = shares([staker('a', '1')], history, 28);
    expect(new Set(merged)).toEqual(new Set([0, 0.5]));
    expect(mean(merged)).toBeCloseTo(0.125, 1);
    expect(shares([staker('a', '1', { mergedEth: 9800 })], history, 28).every(s => s === 0)).toBe(true);
  });

  it('moves a staker on once it starts, and takes each stretch from what is left', () => {
    const history = [{ ...nothing, untouched: [0, 0.5, 0.5, 0.5], merging: [0, 0.8, 0.8, 0.8] }];
    expect(shares([staker('a', '1')], history, 56)[0]).toBeCloseTo(1 - 0.5 * 0.2, 12);
    expect(shares([staker('a', '1')], history, 42)[0]).toBeCloseTo(1 - 0.5 * 0.6, 12);
    expect(shares([staker('a', '1')], history, 56, 0.5)[0]).toBeCloseTo(1 - 0.75 * 0.6, 12);
    expect(shares([staker('a', '1')], history, 0)[0]).toBe(0);
  });

  it('keeps quiet and busy stretches apart, so stakers start together', () => {
    const history = [
      { ...nothing, untouched: [9] },
      { ...nothing, untouched: [0, 1, 1, 1] },
    ];
    const merged = mergedByFork([staker('a', '1'), staker('b', '1')], history, 28, 1);
    const runs = Array.from({ length: 200 }, (_, run) => [...merged(run, 0)]);
    expect(runs.every(([a, b]) => a === b)).toBe(true);
    expect(new Set(runs.map(([a]) => a))).toEqual(new Set([0, 1]));
  });

  it('draws from every stretch when one saw too few stakers in a position', () => {
    const history = [
      { ...nothing, near: [0, 1] },
      { ...nothing, near: [3] },
    ];
    const near = [staker('a', '1'), staker('a', '2', { recentEth: 9800, mergedEth: 9800 })];
    // The second stretch has enough of its own. In the first, one of the four there ever were merged
    expect(mean(shares(near, history, 28))).toBeCloseTo(0.125, 1);
  });
});
