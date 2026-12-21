import { describe, expect, it } from 'vitest';

import type { FctAddressEthBalanceByKeyExposureDaily, FctAddressKeyExposureTransitionDaily } from '@/api/types.gen';

import {
  bunkerVerdict,
  exposureDays,
  flowDays,
  holdersOf,
  largeMoves,
  neverSignedShare,
  type BunkerVerdict,
  type HolderFilter,
} from './key-exposure';

const wei = (eth: number): string => `${BigInt(eth) * 10n ** 18n}`;

const holding = (
  day: string,
  key_exposure: string,
  eth_tier: number,
  usd_tier: number,
  address_count: number,
  eth: number
): FctAddressEthBalanceByKeyExposureDaily => ({
  day_start_date: day,
  key_exposure,
  eth_tier,
  usd_tier,
  address_count,
  balance: wei(eth),
  eth_usd_price: 3000,
});

const transition = (
  day: string,
  from_key_exposure: string,
  to_key_exposure: string,
  address_count: number,
  before: number,
  after: number,
  eth_tier = 1,
  first_signed = from_key_exposure === 'never_signed' && to_key_exposure !== 'contract'
): FctAddressKeyExposureTransitionDaily => ({
  day_start_date: day,
  from_key_exposure,
  to_key_exposure,
  eth_tier,
  first_signed,
  address_count,
  balance_before: wei(before),
  balance_after: wei(after),
});

const everyone: HolderFilter = () => true;
const ethAtLeast =
  (tier: number): HolderFilter =>
  cell =>
    cell.ethTier >= tier;
const usdAtLeast =
  (tier: number): HolderFilter =>
  cell =>
    cell.usdTier >= tier;

describe('exposureDays and holdersOf', () => {
  it('sums the bands a filter keeps, by ETH band or by dollar band, and sorts days', () => {
    const [first, second] = exposureDays([
      holding('2026-12-02', 'never_signed', 10, 0, 50, 2_000),
      holding('2026-12-01', 'never_signed', 1000, 1e6, 3, 4_500),
      holding('2026-12-01', 'never_signed', 100, 0, 40, 1_500),
      holding('2026-12-01', 'never_signed', 1000, 0, 2, 2_200),
      holding('2026-12-01', 'signed', 10000, 1e7, 2, 30_000),
    ]);
    if (!first || !second) throw new Error('missing days');
    expect(first.day).toBe('2026-12-01');
    expect(holdersOf(first, everyone).never_signed).toEqual({ count: 45, eth: 8_200 });
    expect(holdersOf(first, ethAtLeast(1000)).never_signed).toEqual({ count: 5, eth: 6_700 });
    expect(holdersOf(first, usdAtLeast(1e6)).never_signed).toEqual({ count: 3, eth: 4_500 });
    expect(holdersOf(first, usdAtLeast(1e6)).signed).toEqual({ count: 2, eth: 30_000 });
    expect(holdersOf(second, usdAtLeast(1e6)).never_signed).toEqual({ count: 0, eth: 0 });
  });
});

describe('flowDays', () => {
  it('splits first signings into holders that kept their ETH there and those that moved it out, at what they held before', () => {
    const [day] = flowDays(
      [
        transition('2026-12-03', 'below_1_eth', 'never_signed', 4, 0, 800),
        transition('2026-12-03', 'never_signed', 'signed', 2, 300, 120),
        transition('2026-12-03', 'never_signed', 'below_1_eth', 5, 900, 0),
        transition('2026-12-03', 'never_signed', 'below_1_eth', 3, 60, 0, 1, false),
        transition('2026-12-03', 'never_signed', 'contract', 1, 50, 50),
        transition('2026-12-03', 'below_1_eth', 'signed', 9, 0, 400, 1, true),
        transition('2026-12-03', 'never_signed', 'never_signed', 70, 9_000, 9_100, 1, false),
      ],
      ['2026-12-03']
    );
    expect(day?.newHolders).toEqual({ count: 4, eth: 800 });
    expect(day?.signedKept).toEqual({ count: 2, eth: 300 });
    expect(day?.signedMovedOut).toEqual({ count: 5, eth: 900 });
  });

  it('keeps moves whose larger balance is in the band or above', () => {
    const [day] = flowDays(
      [
        transition('2026-12-03', 'below_1_eth', 'never_signed', 4, 0, 800, 100),
        transition('2026-12-03', 'below_1_eth', 'never_signed', 1, 0, 5_000, 1000),
        transition('2026-12-03', 'never_signed', 'signed', 2, 30_000, 100, 10000),
      ],
      ['2026-12-03'],
      1000
    );
    expect(day?.newHolders).toEqual({ count: 1, eth: 5_000 });
    expect(day?.signedKept).toEqual({ count: 2, eth: 30_000 });
  });

  it('gives days without moves zero, and ignores days outside the list', () => {
    const days = flowDays([transition('2026-12-05', 'below_1_eth', 'never_signed', 4, 0, 800)], ['2026-12-04']);
    const none = { count: 0, eth: 0 };
    expect(days).toEqual([{ day: '2026-12-04', newHolders: none, signedKept: none, signedMovedOut: none }]);
  });
});

describe('largeMoves', () => {
  const balances = (entries: [string, string, number][]): Map<string, { exposure: string; eth: number }> =>
    new Map(entries.map(([address, exposure, eth]) => [address, { exposure, eth }]));

  it('counts changes of 10,000 ETH or more in never-signed ETH, both ways, against the last day total', () => {
    const moves = largeMoves(
      balances([
        ['0xleft', 'never_signed', 86_000],
        ['0xsmall', 'never_signed', 50_000],
        ['0xsigned', 'never_signed', 40_000],
      ]),
      balances([
        ['0xnew', 'never_signed', 100_000],
        ['0xsmall', 'never_signed', 59_000],
        ['0xsigned', 'signed', 40_000],
      ]),
      { first: 3000, last: 3000 },
      everyone,
      1_000_000
    );
    expect(moves.map(m => [m.address, m.from, m.to, m.points])).toEqual([
      ['0xnew', 0, 100_000, 10],
      ['0xleft', 86_000, 0, -8.6],
      ['0xsigned', 40_000, 0, -4],
    ]);
  });

  it('counts ETH only while the address is in the holder bands, at each day’s price', () => {
    const moves = largeMoves(
      balances([
        ['0xa', 'never_signed', 300_000],
        ['0xb', 'never_signed', 90_000],
      ]),
      balances([
        ['0xa', 'never_signed', 300_000],
        ['0xb', 'never_signed', 120_000],
      ]),
      { first: 4000, last: 3000 },
      usdAtLeast(1e9),
      2_000_000
    );
    expect(moves.map(m => [m.address, m.from, m.to])).toEqual([['0xa', 300_000, 0]]);
    expect(
      largeMoves(
        balances([['0xb', 'never_signed', 90_000]]),
        balances([['0xb', 'never_signed', 120_000]]),
        { first: 3000, last: 3000 },
        ethAtLeast(100_000),
        1_000_000
      )
    ).toEqual([{ address: '0xb', from: 0, to: 120_000, points: 12 }]);
  });
});

describe('bunkerVerdict', () => {
  it("answers yes when the holders' share rises, even as a falling price shrinks the dollar band", () => {
    const verdict = bunkerVerdict(
      exposureDays([
        holding('2026-11-01', 'never_signed', 1000, 1e6, 10, 1_000),
        holding('2026-11-01', 'signed', 1000, 1e6, 90, 9_000),
        holding('2026-12-01', 'never_signed', 1000, 1e6, 6, 600),
        holding('2026-12-01', 'never_signed', 100, 0, 4, 400),
        holding('2026-12-01', 'signed', 1000, 1e6, 40, 4_000),
        holding('2026-12-01', 'signed', 100, 0, 50, 5_000),
      ]),
      usdAtLeast(1e6)
    );
    expect(verdict).toMatchObject({ from: '2026-11-01', to: '2026-12-01', shareFrom: 0.1, state: 'rising' });
    expect(verdict?.shareTo).toBeCloseTo(600 / 4_600);
  });

  const moveFromTenPercent = (neverSignedAfter: number): BunkerVerdict['state'] | undefined =>
    bunkerVerdict(
      exposureDays([
        holding('2026-11-01', 'never_signed', 10, 0, 1, 1_000),
        holding('2026-11-01', 'signed', 10, 0, 1, 9_000),
        holding('2026-12-01', 'never_signed', 10, 0, 1, neverSignedAfter),
        holding('2026-12-01', 'signed', 10, 0, 1, 10_000 - neverSignedAfter),
      ]),
      everyone
    )?.state;

  it('counts a move of half a point either way as a change, and anything smaller as none', () => {
    expect(moveFromTenPercent(1_049)).toBe('flat');
    expect(moveFromTenPercent(1_050)).toBe('rising');
    expect(moveFromTenPercent(951)).toBe('flat');
    expect(moveFromTenPercent(950)).toBe('falling');
  });

  it('gives no verdict for holders with no ETH', () => {
    const days = exposureDays([
      holding('2026-11-01', 'never_signed', 100000, 1e8, 1, 200_000),
      holding('2026-12-01', 'never_signed', 100000, 1e8, 1, 150_000),
    ]);
    expect(bunkerVerdict(days, usdAtLeast(1e9))).toBeNull();
  });
});

describe('neverSignedShare', () => {
  it('takes the share of ETH or of addresses, which differ when holders differ in size', () => {
    const [day] = exposureDays([
      holding('2026-12-01', 'never_signed', 10, 0, 30, 600),
      holding('2026-12-01', 'signed', 10000, 1e7, 10, 5_000),
      holding('2026-12-01', 'contract', 100, 0, 60, 4_400),
    ]);
    if (!day) throw new Error('missing day');
    expect(neverSignedShare(holdersOf(day, everyone))).toBeCloseTo(0.06);
    expect(neverSignedShare(holdersOf(day, everyone), 'count')).toBeCloseTo(0.3);
    expect(neverSignedShare(holdersOf(day, usdAtLeast(1e6)), 'count')).toBe(0);
    expect(neverSignedShare(holdersOf(day, usdAtLeast(1e9)))).toBeNull();
  });
});
