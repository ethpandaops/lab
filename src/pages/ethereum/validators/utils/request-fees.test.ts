import { describe, expect, it } from 'vitest';

import { formatRequestFee, formatWait, NORMAL_EXCESS, normalFeeAt, requestFeeWei } from './request-fees';

describe('requestFeeWei', () => {
  it.each([
    [0, 1n],
    // The next two are fees the consolidation contract itself reported on Mainnet
    [73, 72n],
    [488, 2_929_454_012_331n],
    [1779, 2_803_093_448_364_440_497_666_765_403_299_899_418_072_173_421n],
  ])('gives the fee of an excess of %i', (excess, fee) => {
    expect(requestFeeWei(excess)).toBe(fee);
  });

  it('is below 0.001 ETH up to the normal excess and not after it', () => {
    expect(requestFeeWei(NORMAL_EXCESS)).toBeLessThan(10n ** 15n);
    expect(requestFeeWei(NORMAL_EXCESS + 1)).toBeGreaterThan(10n ** 15n);
  });
});

describe('formatRequestFee', () => {
  it.each([
    [0, '1 wei'],
    [100, '357 wei'],
    [400, '16.5 gwei'],
    [587, '0.000991 ETH'],
    [704, '0.966 ETH'],
    [1000, '35.2M ETH'],
    [1022, '128M ETH'],
    [1023, 'More ETH than exists'],
    [500_000, 'More ETH than exists'],
  ])('shows the fee of an excess of %i as %s', (excess, text) => {
    expect(formatRequestFee(excess)).toBe(text);
  });
});

describe('normalFeeAt', () => {
  it('counts the blocks each contract needs to work the excess off', () => {
    expect(normalFeeAt('withdrawal', { excess: 1194, waiting: 0, time: 1000 })).toBe(1000 + 304 * 12);
    expect(normalFeeAt('consolidation', { excess: 1379, waiting: 978, time: 1000 })).toBe(1000 + 792 * 12);
  });

  it('is null once the fee is normal, also while it is above 1 wei', () => {
    expect(normalFeeAt('consolidation', { excess: NORMAL_EXCESS, waiting: 0, time: 1000 })).toBeNull();
  });
});

describe('formatWait', () => {
  it.each([
    [0, '1m'],
    [61, '2m'],
    [3600, '1h'],
    [3600 * 2 + 1, '2h 1m'],
    [3600 * 24, '1d'],
    [3600 * 51, '2d 3h'],
  ])('shows %i seconds as %s', (seconds, text) => {
    expect(formatWait(seconds)).toBe(text);
  });
});
