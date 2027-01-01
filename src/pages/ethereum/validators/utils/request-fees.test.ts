import { describe, expect, it } from 'vitest';

import {
  excessAt,
  expensiveSeconds,
  expensiveSince,
  feeLine,
  formatRequestFee,
  formatWait,
  joinBuckets,
  lineFrom,
  NORMAL_EXCESS,
  normalFeeAt,
  requestFeeWei,
  withNow,
  type FeeBucket,
} from './request-fees';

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
    [3600 * 24, '24h'],
    [3600 * 48, '2d'],
    [3600 * 51, '2d 3h'],
  ])('shows %i seconds as %s', (seconds, text) => {
    expect(formatWait(seconds)).toBe(text);
  });
});

describe('feeLine', () => {
  // 10 consolidations over the target at block 100, then 3 at block 104, and nothing up to block 130
  const blocks = [
    { block: 100, time: 1200, excess: 10 },
    { block: 104, time: 1248, excess: 8 },
    { block: 130, time: 1560, excess: 0 },
  ];

  it('falls by the target per block, jumps where requests came in, and rests at 0', () => {
    expect(feeLine('consolidation', blocks)).toEqual([
      [1200, 10],
      [1248, 6],
      [1248, 8],
      [1344, 0],
      [1560, 0],
    ]);
  });

  it('reads the excess between blocks, and cuts a line at a time', () => {
    const line = feeLine('consolidation', blocks);
    expect(excessAt(line, 1224)).toBe(8);
    expect(excessAt(line, 1248)).toBe(8);
    expect(excessAt(line, 1100)).toBe(0);
    expect(excessAt(line, 9999)).toBe(0);
    expect(lineFrom(line, 1224)).toEqual([[1224, 8], ...line.slice(1)]);
  });
});

describe('expensive time', () => {
  // 594 exits over the target: 4 blocks above 587, at 2 a block
  const line = feeLine('withdrawal', [
    { block: 10, time: 1000, excess: 594 },
    { block: 20, time: 1120, excess: 574 },
  ]);

  it('counts the seconds over 0.001 ETH, within the times asked for', () => {
    expect(expensiveSeconds(line, 0, 2000)).toBeCloseTo(42);
    expect(expensiveSeconds(line, 1012, 1024)).toBe(12);
    expect(expensiveSeconds(line, 1100, 2000)).toBe(0);
  });

  it('says since when a fee that is still over it has been', () => {
    expect(expensiveSince(line)).toBeNull();
    expect(
      expensiveSince([
        [0, 700],
        [100, 500],
        [100, 900],
        [200, 800],
      ])
    ).toBe(100);
  });
});

describe('fee buckets', () => {
  const day = (n: number, withdrawal: number, consolidation: number): FeeBucket => ({
    from: n * 86_400,
    to: (n + 1) * 86_400,
    excess: { withdrawal, consolidation },
    expensive: { withdrawal: withdrawal > NORMAL_EXCESS ? 60 : 0, consolidation: 0 },
    highestAt: n * 86_400,
  });

  it('joins them into columns that end with the axis, keeping the highest and the time spent', () => {
    const joined = joinBuckets([day(1, 5, 900), day(2, 700, 1), day(3, 1998, 2), day(4, 3, 4)], 3 * 86_400, 5 * 86_400);
    expect(joined).toEqual([
      day(1, 5, 900),
      {
        from: 2 * 86_400,
        to: 5 * 86_400,
        excess: { withdrawal: 1998, consolidation: 4 },
        expensive: { withdrawal: 120, consolidation: 0 },
        highestAt: 3 * 86_400,
      },
    ]);
  });

  it('leaves days the table is missing without a column', () => {
    const joined = joinBuckets([day(1, 5, 9), day(2, 5, 9), day(8, 700, 1)], 2 * 86_400, 9 * 86_400);
    expect(joined.map(({ from, to }) => [from / 86_400, to / 86_400])).toEqual([
      [1, 3],
      [7, 9],
    ]);
  });

  it('takes in a burst the table does not have yet, in the bucket it has or a new one', () => {
    const now = (time: number): Parameters<typeof withNow>[2] => ({
      withdrawal: { excess: 1998, waiting: 0, time },
      consolidation: { excess: 1, waiting: 0, time },
    });
    expect(withNow([day(1, 5, 9)], 86_400, now(86_400 * 1.5))).toEqual([
      { ...day(1, 5, 9), excess: { withdrawal: 1998, consolidation: 9 } },
    ]);
    expect(withNow([day(1, 5, 9)], 86_400, now(86_400 * 2.5)).map(bucket => [bucket.from, bucket.excess])).toEqual([
      [86_400, { withdrawal: 5, consolidation: 9 }],
      [2 * 86_400, { withdrawal: 1998, consolidation: 1 }],
    ]);
  });
});
