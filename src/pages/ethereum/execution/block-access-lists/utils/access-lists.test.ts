import { describe, expect, it } from 'vitest';

import {
  averageList,
  atInterval,
  averageOverlap,
  capPercent,
  ceilingByFullness,
  formatPercent,
  itemCap,
  outlierCutoff,
  sharePercent,
  speedupCeiling,
} from './access-lists';

describe('access list helpers', () => {
  it('shows shares as percents to one decimal', () => {
    expect(sharePercent(0.6912)).toBe(69.1);
    expect(sharePercent(0)).toBe(0);
    expect(sharePercent(undefined)).toBeNull();
  });

  it("turns the largest transaction's share of execution gas into a speedup ceiling", () => {
    expect(speedupCeiling(0.037757)).toBe(26.5);
    expect(speedupCeiling(0.25)).toBe(4);
    expect(speedupCeiling(1)).toBe(1);
    expect(speedupCeiling(0)).toBeNull();
    expect(speedupCeiling(undefined)).toBeNull();
  });

  it("works a day's item cap back from its largest access list and the share of the cap it used", () => {
    // Sepolia, 27 Oct 2026: a 200M gas limit, so a cap of 100,000 items
    const cap = itemCap({ max_bal_items: 3494, max_bal_item_limit_used: 0.03494 });
    expect(cap).toBeCloseTo(100_000);
    expect(capPercent(1536, cap)).toBe(1.5);
    expect(capPercent(3494, cap)).toBe(3.5);
  });

  it('has no cap without a share of it used, and no percent without items or a cap', () => {
    expect(itemCap({ max_bal_items: 3494, max_bal_item_limit_used: 0 })).toBeNull();
    expect(itemCap({ max_bal_items: 3494 })).toBeNull();
    expect(itemCap({ max_bal_item_limit_used: 0.03 })).toBeNull();
    expect(itemCap(undefined)).toBeNull();
    expect(capPercent(1536, null)).toBeNull();
    expect(capPercent(undefined, 100_000)).toBeNull();
  });

  it('weighs each day by its blocks when it averages lists and overlap over a range', () => {
    const rows = [
      {
        block_count: 100,
        avg_bal_items: 50,
        avg_account_count: 30,
        max_bal_items: 100,
        max_bal_item_limit_used: 0.001,
        avg_independent_transaction_share: 0.9,
      },
      {
        block_count: 300,
        avg_bal_items: 90,
        avg_account_count: 70,
        max_bal_items: 200,
        max_bal_item_limit_used: 0.002,
        avg_independent_transaction_share: 0.7,
      },
    ];
    expect(averageList(rows)).toMatchObject({ items: 80, accounts: 60 });
    expect(averageList(rows)?.capPercent).toBeCloseTo(0.08);
    expect(averageOverlap(rows)).toBeCloseTo(25);
    expect(averageList([])).toBeNull();
    expect(averageOverlap([])).toBeNull();
  });

  it('splits the ceiling by how full blocks are, and gives none for a band with too few', () => {
    const blocks = (count: number, gasUsed: number, share: number): object[] =>
      Array.from({ length: count }, () => ({ gas_limit: 200, gas_used: gasUsed, critical_path_share: share }));
    const bands = ceilingByFullness([...blocks(20, 100, 0.025), ...blocks(19, 99, 0.1), ...blocks(30, 19, 0.5)]);
    expect(bands.map(b => [b.blocks, b.median])).toEqual([
      [20, 40],
      [19, undefined],
      [30, 2],
    ]);
  });

  it('samples at one interval inside the range, and keeps shared blocks when the range moves on', () => {
    expect(atInterval(10, 21, 3)).toEqual([12, 16, 20]);
    expect(atInterval(13, 24, 3)).toEqual([16, 20, 24]);
    expect(atInterval(10, 12, 5)).toEqual([10, 11, 12]);
    expect(atInterval(12, 10, 5)).toEqual([]);
  });

  it('never samples fewer blocks than asked for when the range has them', () => {
    expect(atInterval(1, 11, 5)).toEqual([2, 4, 6, 8, 10]);
    expect(atInterval(1, 1001, 1000)).toHaveLength(1001);
    expect(atInterval(1, 2001, 1000)).toHaveLength(1000);
  });

  it('stops an axis short of far outliers only', () => {
    const typical = Array.from({ length: 199 }, (_, i) => (i % 47) + 1);
    expect(outlierCutoff([...typical, 173])).toBe(50);
    expect(outlierCutoff([...typical, 80])).toBeUndefined();
    expect(outlierCutoff([])).toBeUndefined();
  });

  it('keeps small percentages apart', () => {
    expect([0, 0.004, 0.094, 2.44, 86.6].map(formatPercent)).toEqual(['0%', '<0.01%', '0.09%', '2.4%', '87%']);
  });
});
