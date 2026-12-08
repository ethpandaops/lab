import { describe, expect, it } from 'vitest';

import { NOW_MS } from '@/test-utils/time';

import { dailyConsolidationChurnEth, formatWaitEpochs, rangeStartEpoch } from './consolidations';

const GENESIS = 1_606_824_023;
const ELECTRA = 364_032;

describe('rangeStartEpoch', () => {
  it("starts at the first epoch that begins on the range's first day", () => {
    const firstDay = Date.UTC(2026, 7, 27) / 1000;
    const epoch = rangeStartEpoch(30, ELECTRA, GENESIS, NOW_MS);
    expect(GENESIS + epoch * 384).toBeGreaterThanOrEqual(firstDay);
    expect(GENESIS + (epoch - 1) * 384).toBeLessThan(firstDay);
  });

  it('never starts before Electra', () => {
    expect(rangeStartEpoch(3_650, ELECTRA, GENESIS, NOW_MS)).toBe(ELECTRA);
    expect(rangeStartEpoch(null, ELECTRA, GENESIS, NOW_MS)).toBe(ELECTRA);
  });
});

describe('dailyConsolidationChurnEth', () => {
  it('uses the Electra churn before the Gloas epoch and the Gloas churn from it', () => {
    expect(dailyConsolidationChurnEth(44_410_000, 505_599, 505_600)).toBe(421 * 225);
    expect(dailyConsolidationChurnEth(44_410_000, 505_600, 505_600)).toBe(677 * 225);
    expect(dailyConsolidationChurnEth(44_410_000, 600_000, null)).toBe(421 * 225);
  });
});

describe('formatWaitEpochs', () => {
  it('reads in minutes, then hours, then days', () => {
    expect(formatWaitEpochs(6)).toBe('38 min');
    expect(formatWaitEpochs(50)).toBe('5.3 h');
    expect(formatWaitEpochs(470)).toBe('2.1 days');
  });
});
