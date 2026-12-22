import { describe, expect, it } from 'vitest';

import type { FctExecutionStateSizeDaily } from '@/api/types.gen';

import { formatGasCompact, measuredGrowthGib, pricedGrowthGib, targetGrowthGib } from './state-gas';

const GIB = 2 ** 30;

describe('state gas helpers', () => {
  it('formats gas compactly', () => {
    expect(formatGasCompact(317_415_181_590)).toBe('317.4B');
    expect(formatGasCompact(14_072_866)).toBe('14.1M');
    expect(formatGasCompact(21_000)).toBe('21K');
    expect(formatGasCompact(512)).toBe('512');
  });

  it('reads the annualised state bytes as GiB a year, and nothing for a day without a split', () => {
    expect(pricedGrowthGib({ block_count: 7_200, no_split_block_count: 0, annualised_state_bytes: 140 * GIB })).toBe(
      140
    );
    expect(pricedGrowthGib({ block_count: 7_200, no_split_block_count: 7_200, annualised_state_bytes: 0 })).toBeNull();
    expect(pricedGrowthGib(undefined)).toBeNull();
  });

  it('prices 120 GiB a year at 150M gas and scales with the gas limit', () => {
    expect(targetGrowthGib(150_000_000)).toBe(120);
    expect(targetGrowthGib(200_000_000)).toBe(160);
    expect(targetGrowthGib(undefined)).toBeNull();
  });

  it('annualises the change in account, storage and code bytes, across a month end and a missing snapshot', () => {
    const daily = (GIB * 120) / 365;
    const size = (day: string, bytes: number): FctExecutionStateSizeDaily => ({
      day_start_date: day,
      account_bytes: 400 * GIB,
      storage_bytes: 500 * GIB + bytes,
      contract_code_bytes: 100 * GIB,
      total_bytes: 9_999 * GIB,
    });
    const sizes = [size('2026-11-29', 0), size('2026-11-30', daily), size('2026-12-01', 3 * daily)];
    expect(measuredGrowthGib(sizes, ['2026-11-30', '2026-12-01', '2026-12-02'])).toEqual([120, 240, null]);
  });
});
