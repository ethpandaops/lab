import { describe, expect, it } from 'vitest';

import { measuredGrowthGib, percentOf, pricedGrowthGib, utilisationPercent } from './gas-dimensions';

const GIB = 2 ** 30;

describe('gas dimension helpers', () => {
  it('converts shares and utilisations to percents', () => {
    expect(percentOf(23, 50)).toBe(46);
    expect(percentOf(1, 0)).toBeNull();
    expect(utilisationPercent(0.884)).toBe(88.4);
    expect(utilisationPercent(undefined)).toBeNull();
  });

  it('reads the annualised state bytes as GiB a year', () => {
    expect(pricedGrowthGib({ annualised_state_bytes: 140 * GIB })).toBe(140);
    expect(pricedGrowthGib(undefined)).toBeNull();
  });

  it('annualises the change from the day before, across a month end and a missing snapshot', () => {
    const daily = (GIB * 120) / 365;
    const sizes = [
      { day_start_date: '2026-11-29', total_bytes: 1_000 * GIB },
      { day_start_date: '2026-11-30', total_bytes: 1_000 * GIB + daily },
      { day_start_date: '2026-12-01', total_bytes: 1_000 * GIB + 3 * daily },
    ];
    expect(measuredGrowthGib(sizes, ['2026-11-30', '2026-12-01', '2026-12-02'])).toEqual([120, 240, null]);
  });
});
