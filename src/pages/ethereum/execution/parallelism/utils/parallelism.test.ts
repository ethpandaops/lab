import { describe, expect, it } from 'vitest';

import { capPercent, itemCap, sharePercent, speedupCeiling } from './parallelism';

describe('parallelism helpers', () => {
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
});
