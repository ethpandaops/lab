import { describe, expect, it } from 'vitest';

import { coreLines, MORE, REST } from './lines';
import type { SimulationResult } from './simulation';

/** Shares of a, b, c and stake with no known holder in each run, and how many holders pass ⅓ */
const RUNS = [
  { shares: [0.3, 0.1, 0.05, 0.55], needed: 2 },
  { shares: [0.3, 0.05, 0.2, 0.45], needed: 2 },
  { shares: [0.4, 0.1, 0.05, 0.45], needed: 1 },
  { shares: [0.2, 0.19, 0.1, 0.51], needed: 2 },
];
const result = {
  runs: RUNS.map(r => ({ needed: [r.needed, null, null] })),
  holders: ['a', 'b', 'c', 'unknown'].map(entity => ({ entity })),
  shares: Float32Array.from(RUNS.flatMap(r => r.shares)),
} as unknown as SimulationResult;
const rounded = (values: Float32Array): number[] => [...values].map(v => Math.round(v * 100) / 100);

describe('coreLines', () => {
  const lines = coreLines(result, ['a', 'b', MORE, REST, 'unknown'], 0);

  it('puts runs with fewer holders first, then the most common holders, then the largest first share', () => {
    expect(lines.map(l => l.run)).toEqual([2, 0, 3, 1]);
  });

  it('keeps every share, with holders that pass but have no part of their own together', () => {
    expect(lines.map(l => rounded(l.shares))).toEqual([
      [0.4, 0.1, 0, 0.05, 0.45],
      [0.3, 0.1, 0, 0.05, 0.55],
      [0.2, 0.19, 0, 0.1, 0.51],
      [0.3, 0.05, 0.2, 0, 0.45],
    ]);
  });

  it('starts each line with the holders that pass, so they always reach past the mark', () => {
    const last = lines.at(-1);
    expect([...(last?.lit ?? [])]).toEqual([1, 0, 1, 0, 0]);
    expect(rounded(last?.starts ?? new Float32Array())).toEqual([0, 0.5, 0.3, 0.55, 0.55]);
  });
});
