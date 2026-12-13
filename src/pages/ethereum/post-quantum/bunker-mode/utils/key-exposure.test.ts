import { describe, expect, it } from 'vitest';

import type {
  FctAddressEthBalanceByDormancyDaily,
  FctAddressEthBalanceByKeyExposureDaily,
  FctAddressKeyExposureTransitionDaily,
} from '@/api/types.gen';

import {
  bandShares,
  bunkerVerdict,
  exposureDays,
  flowDays,
  holdersOf,
  idleDays,
  idleOf,
  neverSignedShare,
  reactions,
  type BunkerVerdict,
  type FlowDay,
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
  eth_tier = 1
): FctAddressKeyExposureTransitionDaily => ({
  day_start_date: day,
  from_key_exposure,
  to_key_exposure,
  eth_tier,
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

const flow = (day: string, newEth: number): FlowDay => ({
  day,
  newHolders: { count: 1, eth: newEth },
  signedHolders: { count: 0, eth: 0 },
});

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
  it('counts never-signed holders that signed and moved everything out, at what they held before', () => {
    const [day] = flowDays(
      [
        transition('2026-12-03', 'below_1_eth', 'never_signed', 4, 0, 800),
        transition('2026-12-03', 'never_signed', 'signed', 2, 300, 120),
        transition('2026-12-03', 'never_signed', 'below_1_eth', 5, 900, 0),
        transition('2026-12-03', 'never_signed', 'contract', 1, 50, 50),
        transition('2026-12-03', 'below_1_eth', 'signed', 9, 0, 400),
        transition('2026-12-03', 'never_signed', 'never_signed', 70, 9_000, 9_100),
      ],
      ['2026-12-03']
    );
    expect(day?.newHolders).toEqual({ count: 4, eth: 800 });
    expect(day?.signedHolders).toEqual({ count: 7, eth: 1_200 });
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
    expect(day?.signedHolders).toEqual({ count: 2, eth: 30_000 });
  });

  it('gives days without moves zero, and ignores days outside the list', () => {
    const days = flowDays([transition('2026-12-05', 'below_1_eth', 'never_signed', 4, 0, 800)], ['2026-12-04']);
    expect(days).toEqual([
      { day: '2026-12-04', newHolders: { count: 0, eth: 0 }, signedHolders: { count: 0, eth: 0 } },
    ]);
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

describe('reactions', () => {
  const days = [
    ...['26', '27', '28', '29', '30'].map(d => `2026-11-${d}`),
    ...['01', '02', '03', '04', '05', '06', '07'].map(d => `2026-12-${d}`),
  ];
  const flows = days.map(day => flow(day, day < '2026-12-02' ? 10 : 100));

  it('compares the days from each piece of news with the days before the first, clipped at the range end', () => {
    const { before, after } = reactions(flows.slice(0, 10), [{ day: '2026-12-02', label: 'A' }], 7);
    expect(before).toEqual({ from: '2026-11-26', days: 6, ethPerDay: 10 });
    expect(after).toEqual([
      { from: '2026-12-02', days: 4, ethPerDay: 100, ratio: 10, event: { day: '2026-12-02', label: 'A' } },
    ]);
  });

  it('leaves out news outside the range and measures every rate against the first news in it', () => {
    const { before, after } = reactions(
      flows,
      [
        { day: '2026-12-06', label: 'Later' },
        { day: '2026-10-07', label: 'Earlier' },
        { day: '2026-11-28', label: 'First' },
      ],
      7
    );
    expect(before).toEqual({ from: '2026-11-26', days: 2, ethPerDay: 10 });
    expect(after.map(r => r.event.label)).toEqual(['First', 'Later']);
    expect(after[0]?.ethPerDay).toBeCloseTo((4 * 10 + 3 * 100) / 7);
    expect(after[0]?.ratio).toBeCloseTo((4 * 10 + 3 * 100) / 7 / 10);
    expect(after[1]).toMatchObject({ days: 2, ethPerDay: 100, ratio: 10 });
  });

  it('has no rate before the news when the range starts with it, and nothing without news', () => {
    const { before, after } = reactions(flows.slice(6), [{ day: '2026-12-02', label: 'A' }], 7);
    expect(before).toBeNull();
    expect(after[0]?.ratio).toBeNull();
    expect(reactions(flows, [{ day: '2027-01-01', label: 'A' }], 7)).toEqual({ before: null, after: [] });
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

describe('bandShares', () => {
  it("gives each band the holders' never-signed share of ETH, leaving out bands empty on both days", () => {
    const [first, last] = exposureDays([
      holding('2026-11-01', 'never_signed', 10, 0, 10, 100),
      holding('2026-11-01', 'signed', 10, 0, 30, 300),
      holding('2026-11-01', 'never_signed', 1000, 1e6, 1, 1_000),
      holding('2026-12-01', 'never_signed', 10, 0, 10, 200),
      holding('2026-12-01', 'signed', 10, 0, 30, 300),
      holding('2026-12-01', 'signed', 100000, 1e9, 1, 400_000),
    ]);
    if (!first || !last) throw new Error('missing days');
    expect(bandShares(first, last, 'ethTier', everyone)).toEqual([
      { tier: 10, from: 0.25, to: 0.4 },
      { tier: 1000, from: 1, to: null },
      { tier: 100000, from: null, to: 0 },
    ]);
    expect(bandShares(first, last, 'usdTier', usdAtLeast(1e6))).toEqual([
      { tier: 1e6, from: 1, to: null },
      { tier: 1e9, from: null, to: 0 },
    ]);
  });
});

describe('idleDays and idleOf', () => {
  const idleRow = (
    day: string,
    dormancy: number,
    eth_tier: number,
    usd_tier: number,
    address_count: number,
    eth: number,
    woken_address_count = 0,
    woken: number = 0
  ): FctAddressEthBalanceByDormancyDaily => ({
    day_start_date: day,
    dormancy,
    eth_tier,
    usd_tier,
    address_count,
    balance: wei(eth),
    woken_address_count,
    woken_balance: wei(woken),
    eth_usd_price: 3000,
  });

  it('sums each dormancy band over the bands a filter keeps, held and signed again apart, and sorts days', () => {
    const [first, second] = idleDays([
      idleRow('2026-12-02', 1, 10, 0, 7, 300),
      idleRow('2026-12-01', 0, 10, 0, 50, 2_000),
      idleRow('2026-12-01', 8, 1000, 1e6, 2, 5_000, 1, 1_200),
      idleRow('2026-12-01', 8, 10, 0, 4, 60),
      idleRow('2026-12-01', 3, 1000, 1e6, 1, 1_500, 2, 3_100),
      idleRow('2026-12-01', 7, 10, 0, 9, 900),
    ]);
    if (!first || !second) throw new Error('missing days');
    expect([first.day, second.day]).toEqual(['2026-12-01', '2026-12-02']);

    const all = idleOf(first, everyone);
    expect(all.idle[0]).toEqual({ count: 50, eth: 2_000 });
    expect(all.idle[8]).toEqual({ count: 6, eth: 5_060 });
    expect(all.idle[3]).toEqual({ count: 1, eth: 1_500 });
    expect(all.woken[8]).toEqual({ count: 1, eth: 1_200 });
    expect(all.woken[3]).toEqual({ count: 2, eth: 3_100 });
    expect(all.idle[1]).toEqual({ count: 0, eth: 0 });

    const big = idleOf(first, ethAtLeast(100));
    expect(big.idle[0]).toEqual({ count: 0, eth: 0 });
    expect(big.idle[8]).toEqual({ count: 2, eth: 5_000 });
    expect(idleOf(first, usdAtLeast(1e6)).woken[3]).toEqual({ count: 2, eth: 3_100 });
    expect(idleOf(second, everyone).idle[1]).toEqual({ count: 7, eth: 300 });
  });
});
