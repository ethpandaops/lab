import { describe, expect, it } from 'vitest';

import type { FctExecutionStateSizeDaily } from '@/api/types.gen';

import { measuredGrowthGib, pricedGrowthGib, splitBlocks, targetGrowthGib, utilisationPercent } from './gas-dimensions';

const GIB = 2 ** 30;

describe('gas dimension helpers', () => {
  it('converts utilisations to percents', () => {
    expect(utilisationPercent(0.884)).toBe(88.4);
    expect(utilisationPercent(undefined)).toBeNull();
  });

  it('counts only the blocks with a gas split', () => {
    expect(splitBlocks({ block_count: 7_200, no_split_block_count: 7_100 })).toBe(100);
    expect(splitBlocks(undefined)).toBe(0);
  });

  it('scales the state bytes of blocks with a split to every block of the day, for a year', () => {
    // 100 split blocks bought 100 MiB, 1 MiB each, so 7,168 blocks buy 7 GiB a day and 2,555 GiB a year
    const row = { block_count: 7_100, no_split_block_count: 7_000, state_bytes: 100 * 2 ** 20 };
    expect(pricedGrowthGib(row, 7_168)).toBe(2_555);
    expect(pricedGrowthGib({ block_count: 10, no_split_block_count: 10, state_bytes: 0 }, 7_200)).toBeNull();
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
