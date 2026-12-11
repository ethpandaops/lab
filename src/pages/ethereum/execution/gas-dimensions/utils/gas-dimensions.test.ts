import { describe, expect, it } from 'vitest';

import type { FctExecutionStateSizeDaily } from '@/api/types.gen';

import {
  formatGasCompact,
  gasUsedPercent,
  measuredGrowthGib,
  pricedGrowthGib,
  shareLabel,
  splitBlocks,
  splitGaps,
  targetGrowthGib,
  utilisationPercent,
} from './gas-dimensions';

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

  it('reads gas used against the gas target, half the gas limit, over every block', () => {
    expect(gasUsedPercent({ block_count: 6_736, avg_gas_limit: 199_903_759, gas_used: 683_972_654_407 })).toBe(101.6);
    expect(gasUsedPercent({ block_count: 0, avg_gas_limit: 200_000_000, gas_used: 0 })).toBeNull();
    expect(gasUsedPercent(undefined)).toBeNull();
  });

  it('sums the blocks without a full gas split over the days', () => {
    expect(
      splitGaps([
        { no_split_block_count: 2, incomplete_split_block_count: 0, unreconciled_block_count: 1 },
        undefined,
        { no_split_block_count: 3, incomplete_split_block_count: 4 },
      ])
    ).toEqual({ noSplit: 5, incomplete: 4, unreconciled: 1 });
  });

  it('formats gas compactly', () => {
    expect(formatGasCompact(317_415_181_590)).toBe('317.4G');
    expect(formatGasCompact(14_072_866)).toBe('14.1M');
    expect(formatGasCompact(21_000)).toBe('21.0K');
    expect(formatGasCompact(512)).toBe('512');
  });

  it('labels a share as a whole percent, tiny shares as under 1%', () => {
    expect(shareLabel(317_415_181_590, 476_761_448_700)).toBe('67%');
    expect(shareLabel(1, 1_000)).toBe('<1%');
    expect(shareLabel(0, 1_000)).toBe('0%');
    expect(shareLabel(1, undefined)).toBeNull();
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
