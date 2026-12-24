import { describe, expect, it } from 'vitest';

import type { DimValidatorLabel } from '@/api/types.gen';

import {
  simulate,
  simulation,
  simulationInput,
  type SimulationInput,
  type SimulationParams,
  type SimulationResult,
  type SimulationRows,
  type StakeGroup,
} from './simulation';

const GWEI = 1e9;
const BY_ORGANISATION = 'organisation';
const BY_OPERATOR = 'operator_organisation';

let seed = 0;
/** `count` validators of `eth` each, at an address of their own */
const group = (organisation: string, count: number, eth: number, more: Partial<StakeGroup> = {}): StakeGroup => ({
  seed: ++seed,
  owner: organisation,
  organisation,
  operatorOrganisation: organisation,
  operator: organisation,
  forClients: false,
  oneAddress: true,
  smallCount: count,
  smallEth: count * eth,
  largeEth: [],
  arrivingEth: 0,
  deposits: { starting: [], eth: 0 },
  ...more,
});
const daily = (expected: number): SimulationInput['deposited'] => ({ expected, lastMonth: 0 });
const input = (groups: StakeGroup[], more: Partial<SimulationInput> = {}): SimulationInput => ({
  groups,
  stakers: [],
  mergeHistory: [],
  fullness: { average: 1, own: {} },
  deposited: daily(0),
  exited: daily(0),
  largeDeposits: 0,
  strays: { deposits: 0, exits: 0, merging: 1 },
  active: {
    validators: 0,
    eth: 40e6,
    legacy: 0,
    exiting: { validators: 0, eth: 0 },
    consolidating: { validators: 0, eth: 0 },
  },
  ...more,
});
/** A random pick of `count` in each run */
const any = (count: number): SimulationParams['mergers'] => ({ count, pick: 'random' });
const params = (more: Partial<SimulationParams> = {}): SimulationParams => ({
  days: 0,
  consolidationPace: 1,
  entryPace: 1,
  exitPace: 1,
  flow: 'expected',
  decider: 'organisation',
  splitLido: false,
  communityMerges: false,
  mergers: any(0),
  mergedShare: 1,
  mergedShares: {},
  othersChance: 0,
  registerDays: null,
  maxBalanceEth: 8192,
  coreSize: 6144,
  seed: 0,
  glamsterdam: 0,
  ...more,
});

describe('simulate', () => {
  it('gives the seats to the largest validators and shares the last ones among equals', () => {
    const { holders, ...result } = simulate(
      input([group('a', 5000, 2048), group('b', 3000, 1000), group('c', 1000, 1000), group('d', 9000, 32)]),
      params(),
      BY_ORGANISATION
    );
    const core = 5000 * 2048 + 1144 * 1000;
    expect(result.coreEth).toEqual({ median: core, low: core, high: core });
    expect(result.smallestSeatEth.median).toBe(1000);
    expect(result.validators.median).toBe(18_000);
    expect(result.coreShare.median).toBeCloseTo(core / (core + 2856 * 1000 + 9000 * 32), 12);
    expect(holders.map(h => [h.entity, Math.round(h.share.median * core)])).toEqual([
      ['a', 5000 * 2048],
      ['b', 858 * 1000],
      ['c', 286 * 1000],
      // No seat for its 32 ETH validators, but it is still there
      ['d', 0],
    ]);
    expect(result.runs[0]?.needed).toEqual([1, 1, 1]);
  });

  it('never merges validators of different operators or addresses outside the largest organisations', () => {
    const groups = [
      group('a', 2, 2048, { operator: 'a/1' }),
      group('a', 2, 2048, { operator: 'a/2' }),
      group('a', 1, 2048, { operator: 'a/2' }),
      ...Array.from({ length: 20 }, (_, i) => group(`large-${i}`, 100, 2048)),
      group('small', 2, 40),
      group('small', 2, 40),
    ];
    const merged = simulate(input(groups), params({ mergers: ['a'], othersChance: 1 }), BY_ORGANISATION);
    expect(merged.largest).not.toContain('a');

    const top = simulate(input(groups.slice(0, 3)), params({ mergers: ['a'] }), BY_ORGANISATION);
    expect(top.validators.median).toBe(2);
    expect(top.smallestSeatEth.median).toBe(4096);
    expect(simulate(input(groups.slice(-2)), params({ mergers: any(0) }), BY_ORGANISATION).validators.median).toBe(4);
    expect(merged.validators.median).toBe(2000 + 1 + 1 + 1 + 2);
  });

  it('merges only the chosen share of an organisation, its smallest validators first', () => {
    const groups = [group('a', 512, 32, { largeEth: [2048, 2048] })];
    const half = simulate(input(groups), params({ mergers: ['a'], mergedShare: 0.8 }), BY_ORGANISATION);
    // 0.8 of 20,480 ETH is all 16,384 ETH of small validators: two of 8,192 beside the two of 2,048
    expect(half.validators.median).toBe(4);
    expect(half.smallestSeatEth.median).toBe(2048);
  });

  it('only adds merges to a run as a chance or a count goes up', () => {
    const groups = [
      ...Array.from({ length: 24 }, (_, i) => group(`o${i}`, 400 + i, 32)),
      ...Array.from({ length: 300 }, (_, i) => group('unknown', 5 + (i % 7), 32)),
    ];
    const validators = (more: Partial<SimulationParams>): number[] =>
      simulate(input(groups), params(more), BY_ORGANISATION).runs.map(r => r.validators);
    const steps = [
      { mergers: any(4), othersChance: 0.2 },
      { mergers: any(5), othersChance: 0.2 },
      { mergers: any(5), othersChance: 0.6 },
      { mergers: any(20), othersChance: 1 },
    ].map(validators);
    for (let i = 1; i < steps.length; i++) {
      expect(steps[i]?.every((n, run) => n <= (steps[i - 1]?.[run] ?? 0))).toBe(true);
    }
    expect(new Set(steps[0]).size).toBeGreaterThan(20);
    expect(validators({ mergers: any(4), othersChance: 0.2 })).toEqual(steps[0]);
  });

  it('merges about as many addresses as the chance says', () => {
    const groups = [
      ...Array.from({ length: 20 }, (_, i) => group(`o${i}`, 1000, 32)),
      ...Array.from({ length: 2000 }, () => group('unknown', 2, 32)),
    ];
    const { validators } = simulate(input(groups), params({ othersChance: 0.3 }), BY_ORGANISATION);
    expect(20_000 + 4000 - validators.median).toBeGreaterThan(560);
    expect(20_000 + 4000 - validators.median).toBeLessThan(640);
  });

  it('takes exits off everyone alike, smallest validators first', () => {
    const groups = [group('a', 6400, 32), group('b', 100, 2048), group('c', 64, 32, { largeEth: [2048] })];
    const total = 6400 * 32 + 100 * 2048 + 64 * 32 + 2048;
    const { validators, everyone } = simulate(
      // Enough for a quarter to have left after ten days
      input(groups, { exited: daily((total * Math.log(4 / 3)) / 10) }),
      params({ days: 10 }),
      BY_ORGANISATION
    );
    expect(everyone.eth).toBeCloseTo(total * 0.75, 6);
    // c loses a quarter of its 4,096 ETH, all of it from validators of 32
    expect(validators.median).toBeCloseTo(4800 + 75 + 32 + 1, 6);
  });

  /** One stretch in the past, in which every staker that hadn't started merged this share */
  const merging = (share: number): SimulationInput['mergeHistory'] => [
    { merging: [0], paused: [0], near: [0], untouched: [0, share, share, share] },
  ];
  const staker = (organisation: string, smallEth: number): SimulationInput['stakers'][number] => ({
    organisation,
    operatorOrganisation: organisation,
    smallEth,
    recentEth: 0,
    mergedEth: 0,
  });

  it('merges small validators before the fork as stakers did in the past, as full as their holder makes them', () => {
    const groups = [group('a', 6400, 32), group('b', 100, 2048), group('c', 6400, 32)];
    const more = {
      stakers: [staker('a', 6400 * 32)],
      mergeHistory: merging(0.5),
      fullness: { average: 1, own: { a: 0.5 } },
    };
    const { validators, everyone, smallestSeatEth } = simulate(
      input(groups, more),
      params({ days: 28, coreSize: 150 }),
      BY_ORGANISATION
    );
    // Half of a's 204,800 ETH, in validators half the size they could be. c isn't followed, so it stays as it is
    expect(validators.median).toBeCloseTo(3200 + 100 + 100 + 6400, 6);
    expect(smallestSeatEth.median).toBe(1024);
    expect(everyone.eth).toBeCloseTo(2 * 6400 * 32 + 100 * 2048, 3);
    const paused = simulate(input(groups, more), params({ days: 28, consolidationPace: 0 }), BY_ORGANISATION);
    expect(paused.validators.median).toBeCloseTo(2 * 6400 + 100, 6);
  });

  it('merges the same stake at the fork however much of it merged before', () => {
    const groups = [group('a', 6400, 32, { largeEth: [2048, 2048] }), group('b', 640, 32)];
    const after = (days: number, more: Partial<SimulationParams>): number =>
      simulate(
        input(groups, { stakers: [staker('a', 6400 * 32)], mergeHistory: merging(0.5) }),
        params({ days, mergers: ['a'], ...more }),
        BY_ORGANISATION
      ).validators.median;
    // 208,896 ETH is 25.5 validators of 8,192
    expect(after(0, {})).toBe(26 + 640);
    expect(after(28, {})).toBeCloseTo(26 + 640, 6);
    // Half of it, small ones first: 3,264 of the 6,400 with nothing merged before, and all of what is left small after
    expect(after(0, { mergedShare: 0.5 })).toBeCloseTo(13 + (6400 - 3264) + 2 + 640, 6);
    expect(after(28, { mergedShare: 0.5 })).toBeCloseTo(13 + 50 - 1 + 2 + 640, -1);
  });

  it('exits validators without a new key, a small staker or an unnamed address all at once', () => {
    const groups = [
      group('large', 4000, 32),
      ...Array.from({ length: 200 }, (_, i) => group(`small-${i}`, 10, 32)),
      ...Array.from({ length: 200 }, () => group('unknown', 10, 32)),
    ];
    const run = (registerDays: number | null, more: Partial<SimulationParams> = {}): ReturnType<typeof simulate> =>
      simulate(input(groups), params({ registerDays, ...more }), BY_ORGANISATION);
    expect(run(null).validators.median).toBe(8000);
    expect(run(0).validators.high).toBe(0);
    expect(run(0).everyone.eth).toBe(0);
    expect(run(90).everyone.eth).toBeLessThan(0.9 * run(null).everyone.eth);
    const others = run(90)
      .runs.map(r => r.validators)
      .sort((a, b) => a - b)[500];
    expect(others).toBeGreaterThan(4000 + 0.7 * 4000);
    expect(others).toBeLessThan(4000 + 0.8 * 4000);
    expect(run(180).validators.median).toBeGreaterThan(run(30).validators.median);
  });

  it('registers slowly only at large stakers that run validators for clients', () => {
    const large = (forClients: boolean): Array<number | undefined> => {
      const { holders } = simulate(
        input([group('large', 4000, 32, { forClients })]),
        params({ registerDays: 105 }),
        BY_ORGANISATION
      );
      const { median, low } = holders[0]?.validators ?? {};
      return [low, median];
    };
    // Four of them had done 46%, 67%, 78% and all of it after 105 days, and the other large ones all of it
    expect(large(false)).toEqual([4000, 4000]);
    expect(large(true)[0]).toBeCloseTo(0.46 * 4000, 6);
    expect(large(true)[1]).toBeLessThan(0.8 * 4000);
  });

  it('only merges stake that registers in time, and never registers more of it for merging', () => {
    const unnamed = Array.from({ length: 2000 }, () => group('unknown', 10, 32));
    const registered = (groups: StakeGroup[], registerDays: number, more: Partial<SimulationParams>): number => {
      const { coreEth } = simulate(
        input(groups),
        params({ registerDays, coreSize: 1_000_000, ...more }),
        BY_ORGANISATION,
        200
      );
      return coreEth.median / groups.reduce((sum, g) => sum + g.smallEth, 0);
    };
    // After 105 days 68% of validators nobody is named for had been done, and 19% after a day
    for (const [days, share] of [
      [105, 0.68],
      [1, 0.19],
      [0, 0],
    ] as const) {
      for (const othersChance of [0, 0.5, 0.9, 1]) {
        expect(registered(unnamed, days, { othersChance })).toBeCloseTo(share, 1);
      }
    }
    // Slow large ones, whether picked at random, by name or not at all: 73% on average
    const clients = Array.from({ length: 20 }, (_, i) => group(`c${i}`, 4000, 32, { forClients: true }));
    for (const mergers of [any(0), any(10), any(20), ['c1', 'c2']]) {
      expect(registered(clients, 105, { mergers })).toBeCloseTo(0.73, 1);
    }
  });

  it('registers validators that are too large to merge like any others', () => {
    const groups = Array.from({ length: 200 }, () => group('unknown', 0, 0, { largeEth: [2048, 2048] }));
    const left = (othersChance: number): number =>
      simulate(input(groups), params({ registerDays: 105, othersChance, maxBalanceEth: 2048 }), BY_ORGANISATION)
        .validators.median;
    expect(left(0)).toBeCloseTo(400 * 0.68, -1);
    expect(left(1)).toBe(left(0));
  });

  it('brings new stake in as large and small validators, no faster than the chain lets it', () => {
    const groups = [group('a', 6400, 32), group('b', 100, 2048), group('c', 0, 32, { largeEth: [500] })];
    const run = (more: Partial<SimulationInput>): ReturnType<typeof simulate> =>
      simulate(input(groups, { largeDeposits: 0.6, ...more }), params({ days: 2 }), BY_ORGANISATION);
    const total = 6400 * 32 + 100 * 2048 + 500;
    const slow = run({ deposited: daily(10_240) });
    expect(slow.everyone.eth).toBeCloseTo(total + 20_480, 6);
    expect(slow.holders.find(h => h.entity === 'b')?.eth).toBeCloseTo(204_800 + 0.6 * 20_480, 6);
    expect(run({ deposited: daily(1e6) }).everyone.eth).toBeCloseTo(total + 2 * 57_600, 6);

    // 230,400 ETH already waiting is twice what fits in two days, so half of it lands and nothing after it
    const queue = group('d', 0, 32, { deposits: { starting: Array.from({ length: 7200 }, () => 32), eth: 0 } });
    const full = simulate(
      input([...groups, queue], { deposited: daily(1e6), largeDeposits: 0.6 }),
      params({ days: 2 }),
      BY_ORGANISATION
    );
    const landed = full.holders.find(h => h.entity === 'd');
    expect(landed?.eth).toBe(115_200);
    expect(landed?.validators.median ?? 0).toBeCloseTo(3600, 6);
    expect(full.everyone.eth).toBeCloseTo(total + 115_200, 3);
  });

  it('adds deposits and takes exits off the same stake, however long the wait', () => {
    const stakeAfter = (deposited: number, exited: number, days: number): number =>
      simulate(
        input([group('a', 1000, 32)], { deposited: daily(deposited), exited: daily(exited) }),
        params({ days }),
        BY_ORGANISATION
      ).everyone.eth;
    expect(stakeAfter(3200, 16_000, 1)).toBeCloseTo(35_200 * Math.exp(-16_000 / 35_200), 6);
    expect(stakeAfter(4000, 3200, 10)).toBeCloseTo(72_000 * Math.exp(-32_000 / 72_000), 6);
    // They take from what is left, so they never empty the chain
    expect(stakeAfter(0, 4000, 100)).toBeCloseTo(32_000 * Math.exp(-400_000 / 32_000), 6);
  });

  it('still merges an address of two validators after some of their stake exits', () => {
    const groups = [
      ...Array.from({ length: 20 }, (_, i) => group(`o${i}`, 1000, 2048)),
      ...Array.from({ length: 1000 }, () => group('unknown', 2, 32)),
    ];
    const { validators } = simulate(
      input(groups, { exited: daily(10_000) }),
      params({ days: 1, othersChance: 1 }),
      BY_ORGANISATION
    );
    const left = Math.exp(-10_000 / (20_000 * 2048 + 64_000));
    expect(validators.median).toBeCloseTo(20_000 * left + 1000, 6);
  });

  it('counts holders by operator organisation, and leaves unattributed stake out of the holders that pass', () => {
    const groups = [
      group('a', 1000, 2048, { operatorOrganisation: 'x' }),
      group('b', 1000, 2048, { operatorOrganisation: 'x' }),
      group('unknown', 2000, 2048),
    ];
    expect(simulate(input(groups), params(), BY_ORGANISATION).runs[0]?.needed).toEqual([2, null, null]);
    expect(simulate(input(groups), params(), BY_OPERATOR).runs[0]?.needed).toEqual([1, null, null]);
  });

  it("keeps each run's share of the core for the first holders", () => {
    const groups = Array.from({ length: 21 }, (_, i) => group(`o${i}`, 1000 + i * 50, 32));
    const result = simulate(input(groups), params({ mergers: any(10) }), BY_ORGANISATION, 40);
    const width = result.shares.length / 40;
    expect(width).toBe(Math.min(25, result.holders.length));
    const first = Array.from({ length: 40 }, (_, run) => result.shares[run * width] ?? 0).sort((a, b) => a - b);
    expect(((first[19] ?? 0) + (first[20] ?? 0)) / 2).toBeCloseTo(result.holders[0]?.share.median ?? 0, 6);
  });

  it('lets owners decide across the companies they stake with, and counts either', () => {
    const groups = [
      group('service', 640, 32, { owner: 'fund' }),
      group('other', 640, 32, { owner: 'fund' }),
      group('service', 640, 32, { owner: 'unknown' }),
      ...Array.from({ length: 20 }, (_, i) => group(`large-${i}`, 5000, 32)),
    ];
    const run = (decider: SimulationParams['decider'], mergers: string[]): ReturnType<typeof simulate> =>
      simulate(input(groups), params({ decider, mergers, coreSize: 100_000 }), 'owner');
    const byOwner = run('owner', ['large-0', 'fund']);
    expect(byOwner.largest).not.toContain('fund');
    const alone = simulate(
      input(groups.slice(0, 3)),
      params({ decider: 'owner', mergers: ['fund'], coreSize: 100_000 }),
      'owner'
    );
    // 20,480 ETH with each company, in validators of at most 8,192; the stake with no known owner stays apart
    expect(alone.largest).toEqual(['fund']);
    expect(alone.validators.median).toBe(3 + 3 + 640);
    expect(alone.holders.find(h => h.entity === 'fund')).toMatchObject({ eth: 40_960, validators: { median: 6 } });
    const byService = simulate(input(groups.slice(0, 3)), params({ mergers: ['service'], coreSize: 100_000 }), 'owner');
    expect(byService.largest).toEqual(['service', 'other']);
    expect(byService.validators.median).toBe(3 + 3 + 640);
  });

  it('takes the largest or the smallest of the list, and another share where one is set', () => {
    const groups = Array.from({ length: 20 }, (_, i) => group(`o${i}`, 1024 + 256 * i, 32));
    const validators = (more: Partial<SimulationParams>): number =>
      simulate(input(groups), params(more), BY_ORGANISATION).validators.median;
    const all = validators({});
    expect(all - validators({ mergers: { count: 1, pick: 'largest' } })).toBe(5888 - 23);
    expect(all - validators({ mergers: { count: 1, pick: 'smallest' } })).toBe(1024 - 4);
    expect(all - validators({ mergers: { count: 1, pick: 'largest' }, mergedShares: { o19: 0.5, o18: 0 } })).toBe(
      2944 - 12
    );
  });

  it('splits Lido into node operators that count and decide on their own, and leaves other organisations whole', () => {
    const groups = [
      group('lido', 512, 32, { operator: 'lido/1/1' }),
      group('lido', 256, 32, { operator: 'lido/1/2' }),
      group('b', 256, 32, { operator: 'b/1' }),
    ];
    const split = simulate(
      input(groups),
      params({ splitLido: true, mergers: ['lido/1/1'], coreSize: 2 }),
      BY_ORGANISATION
    );
    expect(split.largest).toEqual(['lido/1/1', 'b', 'lido/1/2']);
    expect(split.holders.filter(h => h.share.high > 0).map(h => h.entity)).toEqual(['lido/1/1']);
    expect(split.validators.median).toBe(2 + 256 + 256);
    expect(simulate(input(groups), params({ splitLido: true }), BY_OPERATOR).holders[0]?.entity).toBe('lido');
  });

  it('only merges validators at one address where their contracts allow no more, all at once', () => {
    const at = (organisation: string): StakeGroup[] => [
      group(organisation, 1, 32),
      group(organisation, 1, 32, { oneAddress: false }),
      group(organisation, 256, 32),
      group(organisation, 256, 32),
    ];
    const merged = (organisation: string): number =>
      simulate(input(at(organisation)), params({ mergers: [organisation] }), BY_ORGANISATION).validators.median;
    expect(merged('rocket-pool')).toBe(1 + 1 + 1 + 1);
    expect(merged('etherfi')).toBe(1 + 1 + 1 + 1);
    // 16,448 ETH in one place is two of 8,192 and one of 64
    expect(merged('b')).toBe(3);
  });

  it('lets each node operator of a split Lido decide at an address they share, and nobody else', () => {
    const large = Array.from({ length: 20 }, (_, i) => group(`big-${i}`, 1000, 32));
    const sharing = (organisation: string): StakeGroup[] =>
      Array.from({ length: 30 }, (_, i) =>
        group(organisation, 256, 32, { seed: 7, operator: `${organisation}/1/${i}` })
      );
    const outcomes = (groups: StakeGroup[], splitLido: boolean): number =>
      new Set(
        simulate(input([...large, ...groups]), params({ splitLido, othersChance: 0.5 }), BY_ORGANISATION).runs.map(
          r => r.validators
        )
      ).size;
    expect(outcomes(sharing('lido'), true)).toBeGreaterThan(8);
    expect(outcomes(sharing('small'), true)).toBe(2);
  });

  it("keeps Lido's community module apart whoever decides, and still counts it as Lido's", () => {
    const groups = [
      group('lido', 512, 32, { operator: 'lido/1/1' }),
      group('lido', 512, 32, { operator: 'lido/3/1' }),
      group('lido', 512, 32, { operator: 'lido/5/1' }),
      group('small', 512, 32, { operator: 'lido/30/1' }),
    ];
    const run = (more: Partial<SimulationParams>): ReturnType<typeof simulate> =>
      simulate(
        input(groups),
        params({ mergers: any(20), othersChance: 1, coreSize: 10_000, ...more }),
        BY_ORGANISATION
      );
    expect(run({}).validators.median).toBe(2 + 512 + 2 + 2);
    expect(run({}).holders.find(h => h.entity === 'lido')?.eth).toBe(3 * 512 * 32);
    expect(run({ splitLido: true }).validators.median).toBe(2 + 512 + 2 + 2);
    expect(run({ communityMerges: true }).validators.median).toBe(8);
    const early = (communityMerges: boolean): number =>
      simulate(
        input([group('lido', 512, 32, { operator: 'lido/3/1' })], {
          stakers: [staker('lido', 512 * 32)],
          mergeHistory: merging(0.5),
        }),
        params({ days: 28, communityMerges }),
        BY_ORGANISATION
      ).validators.median;
    expect(early(false)).toBeCloseTo(512, 6);
    expect(early(true)).toBeCloseTo(256 + 4, 6);

    const crowd = Array.from({ length: 20 }, (_, i) => group(`big-${i}`, 1000, 32));
    const byChance = simulate(
      input([...crowd, ...groups]),
      params({ splitLido: true, othersChance: 1 }),
      BY_ORGANISATION
    );
    expect(byChance.validators.median).toBe(20_000 + 2 + 512 + 2 + 2);
  });

  it('gives the same first runs however many follow, and the same result once all are done', () => {
    const groups = Array.from({ length: 22 }, (_, i) => group(`o${i}`, 1000 + i * 50, 32));
    const settings = params({ mergers: any(10), othersChance: 0.5 });
    const running = simulation(input(groups), settings, BY_ORGANISATION, 60);
    for (let i = 0; i < 25; i++) running.advance();
    expect(running.done).toBe(false);
    expect(running.result()).toEqual(simulate(input(groups), settings, BY_ORGANISATION, 25));
    for (let i = 0; i < 99; i++) running.advance();
    expect(running.done).toBe(true);
    expect(running.result()).toEqual(simulate(input(groups), settings, BY_ORGANISATION, 60));
  });

  it('draws another set of runs for another seed, and the same set for the same one', () => {
    const groups = Array.from({ length: 20 }, (_, i) => group(`o${i}`, 1000 + i * 50, 32));
    const validators = (seedOfSet: number): number[] =>
      simulate(input(groups), params({ mergers: any(10), seed: seedOfSet }), BY_ORGANISATION).runs.map(
        r => r.validators
      );
    expect(validators(1)).toEqual(validators(1));
    expect(validators(1)).not.toEqual(validators(0));
    // Another set, not the same runs in another order
    expect([...validators(1)].sort()).not.toEqual([...validators(0)].sort());
  });

  it('counts all stake when every validator votes, whoever merges', () => {
    const groups = [group('a', 100, 2048), group('b', 6000, 32), group('c', 6000, 32), group('unknown', 5000, 32)];
    const result = simulate(input(groups), params({ coreSize: 1000, mergers: any(3) }), BY_ORGANISATION);
    expect(result.everyone).toEqual({ eth: 748_800, needed: [2, 2, 3] });
  });

  it('counts down from the recorded validators to the ones left at the fork, as the queues let them go', () => {
    const active = {
      validators: 20_000,
      eth: 16_777_216,
      legacy: 1000,
      // 256 ETH leaves an epoch before Glamsterdam and 512 after, so 57,600 and then 115,200 a day
      exiting: { validators: 5400, eth: 5400 * 32 },
      consolidating: { validators: 0, eth: 0 },
    };
    const { timeline, validators } = simulate(
      input([group('a', 13_600, 32)], { active }),
      params({ days: 4, glamsterdam: 1 }),
      BY_ORGANISATION
    );
    expect(timeline).toEqual([
      { day: 0, validators: 20_000 },
      { day: 1, validators: 13_600 + 1000 + 3600 },
      { day: 2, validators: 13_600 + 1000 },
      { day: 3, validators: 13_600 + 1000 },
      { day: 4, validators: 13_600 + 1000 },
    ]);
    expect(validators.median).toBeCloseTo(13_600, 6);
  });
});

describe('runs on the way to the fork', () => {
  const groups = [
    group('a', 40_000, 32, { largeEth: Array(1000).fill(2048) }),
    group('b', 30_000, 32),
    group('c', 0, 0, { largeEth: Array(3000).fill(1900) }),
  ];
  const stakers = [
    { organisation: 'a', operatorOrganisation: 'a', smallEth: 40_000 * 32, recentEth: 0, mergedEth: 0 },
    { organisation: 'b', operatorOrganisation: 'b', smallEth: 30_000 * 32, recentEth: 0, mergedEth: 0 },
  ];
  const mergeHistory = [
    { merging: [1, 0.2, 0.4, 0.9], paused: [2, 0.1, 0.3], near: [3, 0.5], untouched: [3, 0.2, 0.6] },
  ];
  const total = 70_000 * 32 + 1000 * 2048 + 3000 * 1900;
  const strays = { deposits: 0.0009, exits: 0.0014, merging: 11 };
  const run = (
    days: number,
    more: Partial<SimulationInput> = {},
    set: Partial<SimulationParams> = {}
  ): SimulationResult =>
    simulate(
      input(groups, { stakers, mergeHistory, strays, ...more }),
      params({ days, coreSize: 1_000_000, ...set }),
      BY_ORGANISATION
    );
  const wide = ({ low, high }: { low: number; high: number }): number => high - low;

  it('keep every holder its ETH, whatever merges before the fork or at it', () => {
    const still = { deposits: 0, exits: 0, merging: 11 };
    expect(wide(run(126, { strays: still }).validators)).toBeGreaterThan(10_000);
    for (const set of [
      {},
      { mergers: any(2) },
      { mergers: ['a'], mergedShare: 0.4 },
      { mergers: any(3), othersChance: 1 },
    ]) {
      const { runs, holders, shares } = run(126, { strays: still }, set);
      runs.forEach((r, i) => {
        expect(r.coreEth / total).toBeCloseTo(1, 9);
        holders.forEach(({ entity }, k) => {
          const own = groups.find(g => g.organisation === entity);
          const eth = (own?.smallEth ?? 0) + (own?.largeEth.reduce((sum, e) => sum + e, 0) ?? 0);
          expect((shares[i * holders.length + k] ?? 0) * r.coreEth).toBeCloseTo(eth, -1);
        });
      });
    }
  });

  it('only gain ETH as fast as the chain lets deposits in, and only lose what exits', () => {
    const flows = { deposited: daily(30_000), exited: daily(20_000) };
    const { runs, coreEth } = run(100, flows);
    const most = total + 100 * 57_600;
    for (const r of runs) {
      expect(r.coreEth).toBeGreaterThanOrEqual(0);
      expect(r.coreEth).toBeLessThanOrEqual(most);
    }
    expect(wide(coreEth)).toBeGreaterThan(100 * 0.0014 * total);
    // Turned off, neither moves anything in any run
    const off = run(100, flows, { entryPace: 0, exitPace: 0 });
    expect(off.coreEth.low / total).toBeCloseTo(1, 9);
    expect(off.coreEth.high / total).toBeCloseTo(1, 9);
  });

  it('are all the same with no time to go, and stray further the more there is', () => {
    const flows = { deposited: daily(10_000), exited: daily(10_000) };
    const [none, month, half] = [run(0, flows), run(30, flows), run(180, flows)];
    expect(wide(none.validators)).toBe(0);
    expect(wide(month.coreEth)).toBeGreaterThan(0);
    expect(wide(half.coreEth)).toBeGreaterThan(3 * wide(month.coreEth));
    expect(run(180, { stakers: [] }, { consolidationPace: 0, entryPace: 0, exitPace: 0 }).validators.low).toBe(
      none.validators.low
    );
  });
});

describe('simulationInput', () => {
  const key = (withdrawal_address: string, organisation: string): Record<string, string> => ({
    withdrawal_address,
    organisation,
    allocator: 'x',
    operator_organisation: organisation,
    operator: organisation,
    principal: 'unknown',
    custodian: 'unknown',
  });
  const services: DimValidatorLabel = { role: 'allocator', label: 'services', kind: 'staking_service' };
  const rows = (more: Partial<SimulationRows> = {}): SimulationRows => ({
    kinds: { organisation: new Map(), allocator: new Map([['services', services]]) },
    addresses: [
      {
        ...key('0x1', 'a'),
        epoch: 5,
        validator_count: 104,
        effective_balance: (100 * 32 + 3 * 2048 + 600) * GWEI,
        large_effective_balances: [2048, 2048, 2048, 600].map(e => e * GWEI),
      },
      {
        ...key('0x2', 'b'),
        epoch: 5,
        validator_count: 1,
        effective_balance: 1000 * GWEI,
        large_effective_balances: [1000 * GWEI],
      },
      { ...key('0x3', 'gone'), epoch: 4, validator_count: 9, effective_balance: 9 * 32 * GWEI },
    ],
    entities: [
      {
        organisation: 'a',
        operator_organisation: 'a',
        credential_type: '0x01',
        active_validator_count: 110,
        active_effective_balance: (100 * 32 + 3 * 2048 + 600 + 6 * 32) * GWEI,
      },
      {
        organisation: 'a',
        operator_organisation: 'a',
        credential_type: '0x00',
        active_validator_count: 50,
        active_effective_balance: 50 * 32 * GWEI,
      },
      {
        organisation: 'b',
        operator_organisation: 'b',
        credential_type: '0x02',
        active_validator_count: 1,
        active_effective_balance: 1000 * GWEI,
      },
    ],
    queues: [
      {
        ...key('0x1', 'a'),
        exit_count: 11,
        exit_effective_balance: (10 * 32 + 2048) * GWEI,
        exit_large_effective_balances: [2048 * GWEI],
        consolidation_source_count: 25,
        consolidation_source_effective_balance: 25 * 32 * GWEI,
        active_consolidation_source_count: 20,
        active_consolidation_source_effective_balance: 20 * 32 * GWEI,
      },
      {
        ...key('0x2', 'b'),
        consolidation_target_effective_balance: 25 * 32 * GWEI,
        deposit_count: 1,
        deposit_amount: 48 * GWEI,
      },
      { ...key('0x9', 'a'), exit_count: 2, exit_effective_balance: 64 * GWEI },
      { ...key('0x8', 'new'), deposit_amount: 2000 * GWEI },
    ],
    consolidations: [
      ['2026-11-24', 500],
      ['2026-11-25', 200],
    ].map(([day_start_date, eth]) => ({
      day_start_date: String(day_start_date),
      organisation: 'a',
      operator_organisation: 'a',
      consolidated_effective_balance: Number(eth) * GWEI,
    })),
    mergeHistory: [],
    deposited: daily(0),
    exited: daily(0),
    largeDeposits: 0,
    strays: { deposits: 0, exits: 0, merging: 1 },
    recentFrom: '2026-11-25',
    ...more,
  });

  it('takes exiting validators out, moves queued consolidations to their targets, and leaves 0x00 validators behind', () => {
    const { groups, stakers, fullness } = simulationInput(rows());
    expect(groups.map(({ seed: _, ...g }) => g)).toEqual([
      expect.objectContaining({
        organisation: 'a',
        smallCount: 70,
        smallEth: 70 * 32,
        largeEth: [2048, 2048, 600],
        arrivingEth: 0,
      }),
      expect.objectContaining({
        organisation: 'b',
        smallCount: 0,
        largeEth: [1000],
        arrivingEth: 800,
        deposits: { starting: [48], eth: 0 },
      }),
      expect.objectContaining({ organisation: 'new', largeEth: [], deposits: { starting: [], eth: 2000 } }),
      // Six validators of `a` are at addresses too small to list, and two of them are exiting
      expect.objectContaining({ organisation: 'a', oneAddress: false, smallCount: 4, smallEth: 4 * 32 }),
    ]);
    // The 800 ETH in the queue counts as merged, with what the queue moved since
    expect(stakers).toEqual([
      { organisation: 'a', operatorOrganisation: 'a', smallEth: 2240, recentEth: 1000, mergedEth: 1500 },
    ]);
    // Nobody has five large validators to show a habit
    expect(fullness).toEqual({ average: 1, own: {} });

    const settled = simulate(input(groups), params({ days: 1 }), BY_ORGANISATION);
    // b's validator fills up with what consolidates into it, and each deposit becomes a validator
    expect(settled.smallestSeatEth.median).toBe(32);
    expect(settled.validators.median).toBeCloseTo(70 + 3 + 2 + 1 + 4, 6);
  });

  it('counts large validators queued to merge once, at the target, and as nothing a staker merged of its small ones', () => {
    const all = rows();
    const address = { ...key('0x1', 'a'), epoch: 5, validator_count: 5, effective_balance: 4100 * GWEI };
    const queue = {
      ...key('0x1', 'a'),
      epoch: 5,
      consolidation_source_count: 2,
      consolidation_source_effective_balance: 1932 * GWEI,
      active_consolidation_source_count: 2,
      active_consolidation_source_effective_balance: 1932 * GWEI,
      consolidation_target_effective_balance: 1932 * GWEI,
    };
    const { groups, stakers } = simulationInput({
      ...all,
      addresses: [{ ...address, large_effective_balances: [2008, 1900].map(e => e * GWEI) }],
      queues: [queue],
      entities: [],
      consolidations: [],
    });
    expect(groups).toMatchObject([{ largeEth: [2008], smallCount: 2, smallEth: 160, arrivingEth: 1932 }]);
    expect(stakers).toEqual([]);

    const left = (large: number[], queued: number): number[] =>
      simulationInput({
        ...all,
        addresses: [
          {
            ...address,
            effective_balance: (large.reduce((sum, e) => sum + e, 0) + 32) * GWEI,
            validator_count: large.length + 1,
            large_effective_balances: large.map(e => e * GWEI),
          },
        ],
        queues: [{ ...queue, active_consolidation_source_effective_balance: queued * GWEI }],
        entities: [],
        consolidations: [],
      }).groups[0]?.largeEth ?? [];
    // Two of four that are nearly alike, and two that aren't
    expect(left([1809, 1808, 1808, 1807], 1808 + 1807)).toEqual([1809, 1808]);
    expect(left([2048, 1024, 600], 2048 + 600)).toEqual([1024]);

    // The same when nothing but large ones is left: no small validators of no ETH
    const gone = simulationInput({
      ...all,
      addresses: [
        { ...address, effective_balance: 3908 * GWEI, large_effective_balances: [2008, 1900].map(e => e * GWEI) },
      ],
      queues: [queue],
      entities: [],
      consolidations: [],
    });
    expect(gone.groups).toMatchObject([{ largeEth: [2008], smallCount: 0, smallEth: 0 }]);
    const { coreEth, coreShare } = simulate(gone, params(), BY_ORGANISATION);
    expect([coreEth.median, coreShare.median]).toEqual([2008 + 1932, 1]);
  });

  it('never leaves more ETH outside the listed addresses than its validators can hold', () => {
    const { groups } = simulationInput({
      ...rows(),
      addresses: [],
      queues: [],
      consolidations: [],
      entities: [
        {
          organisation: 'a',
          operator_organisation: 'a',
          credential_type: '0x02',
          active_validator_count: 1,
          active_effective_balance: 5312 * GWEI,
        },
      ],
    });
    expect(groups).toMatchObject([{ smallCount: 3, smallEth: 5312 }]);
  });

  it('counts everyone active on the day, and the ones that will be gone at the fork', () => {
    expect(simulationInput(rows()).active).toEqual({
      validators: 161,
      eth: 110 * 32 - 4 * 32 + 3 * 2048 + 600 + 50 * 32 + 1000,
      legacy: 50,
      exiting: { validators: 13, eth: 10 * 32 + 2048 + 64 },
      consolidating: { validators: 20, eth: 640 },
    });
  });

  it('works without the queues', () => {
    const { groups } = simulationInput(rows({ queues: [] }));
    expect(groups.map(g => [g.organisation, g.smallCount, g.largeEth.length, g.arrivingEth])).toEqual([
      ['a', 100, 4, 0],
      ['b', 0, 1, 0],
      ['a', 6, 0, 0],
    ]);
  });

  it('starts a validator for each queued deposit of about one, and lands larger ones on the address', () => {
    const waiting = (deposit_count: number, eth: number): SimulationRows =>
      rows({
        addresses: [],
        entities: [],
        queues: [{ ...key('0x5', 'c'), deposit_count, deposit_amount: eth * GWEI }],
      });
    const started = (count: number, eth: number): Array<[number, number, number]> =>
      simulationInput(waiting(count, eth)).groups.map(({ deposits: d }) => [
        d.starting.length,
        d.starting[0] ?? 0,
        d.eth,
      ]);
    expect(started(117, 3744)).toEqual([[117, 32, 0]]);
    expect(started(2, 90)).toEqual([[2, 45, 0]]);
    expect(started(40, 40)).toEqual([[1, 32, 8]]);
    expect(started(1, 2000)).toEqual([[0, 0, 2000]]);
    expect(started(3, 3)).toEqual([]);
  });

  it("learns how full a holder makes its large validators, and everyone's average for the rest", () => {
    const large = (
      address: string,
      organisation: string,
      eth: number,
      count: number
    ): SimulationRows['addresses'][number] => ({
      ...key(address, organisation),
      epoch: 5,
      validator_count: count,
      effective_balance: eth * count * GWEI,
      large_effective_balances: Array.from({ length: count }, () => eth * GWEI),
    });
    const addresses = [large('0x1', 'a', 2048, 6), large('0x2', 'b', 1024, 12), large('0x3', 'c', 1024, 4)];
    expect(simulationInput(rows({ addresses, entities: [], queues: [] })).fullness).toEqual({
      average: 0.75,
      own: { a: 1, b: 0.5 },
    });
  });

  it('gives an address the same seed whoever holds stake at it', () => {
    const address = (organisation: string): SimulationRows['addresses'][number] => ({
      ...key('0x7', organisation),
      epoch: 5,
      validator_count: 2,
      effective_balance: 64 * GWEI,
    });
    const [a, b] = simulationInput(rows({ addresses: [address('a'), address('b')], entities: [], queues: [] })).groups;
    expect(a?.seed).toBe(b?.seed);
  });
});
