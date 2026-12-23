import { describe, expect, it } from 'vitest';

import type { DimValidatorLabel } from '@/api/types.gen';

import {
  simulate,
  simulation,
  simulationInput,
  type SimulationInput,
  type SimulationParams,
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
  oneAddress: true,
  smallCount: count,
  smallEth: count * eth,
  largeEth: [],
  arrivingEth: 0,
  ...more,
});
const input = (groups: StakeGroup[], more: Partial<SimulationInput> = {}): SimulationInput => ({
  groups,
  paces: [],
  depositedPerDay: 0,
  exitedPerDay: 0,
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
  decider: 'organisation',
  splitLido: false,
  communityMerges: false,
  mergers: any(0),
  mergedShare: 1,
  mergedShares: {},
  othersChance: 0,
  maxBalanceEth: 8192,
  coreSize: 6144,
  seed: 0,
  glamsterdam: 0,
  ...more,
});
const shareOf = (result: ReturnType<typeof simulate>, entity: string): number =>
  result.holders.find(h => h.entity === entity)?.share.median ?? 0;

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

  it('spreads exits over everyone, and consolidates each entity at its pace until its small validators run out', () => {
    const groups = [group('a', 6400, 32), group('b', 6400, 32), group('c', 100, 2048)];
    const flows = {
      paces: [
        { organisation: 'a', operatorOrganisation: 'a', consolidatingEth: 1e6 },
        { organisation: 'b', operatorOrganisation: 'b', consolidatingEth: 2048 },
      ],
      exitedPerDay: 6144,
    };
    const still = simulate(input(groups, flows), params({ days: 10, consolidationPace: 0 }), BY_ORGANISATION);
    const total = 2 * 6400 * 32 + 100 * 2048;
    const left = 1 - 61_440 / total;
    expect(still.validators.median).toBeCloseTo((2 * 6400 + 100) * left, 6);

    const moved = simulate(input(groups, flows), params({ days: 10 }), BY_ORGANISATION);
    const a = (6400 * 32 * left) / 2048;
    expect(a).toBe(90);
    const b = 10 + (6400 * 32 * left - 20_480) / 32;
    expect(moved.validators.median).toBeCloseTo(a + b + 100 * left, 6);
    expect(shareOf(moved, 'a')).toBeGreaterThan(shareOf(still, 'a'));
  });

  it('adds deposits and takes exits off the same stake, however long the wait', () => {
    const stakeAfter = (deposited: number, exited: number, days: number): number =>
      simulate(
        input([group('a', 1000, 32)], { depositedPerDay: deposited, exitedPerDay: exited }),
        params({ days }),
        BY_ORGANISATION
      ).everyone.eth;
    expect(stakeAfter(3200, 16_000, 1)).toBeCloseTo(19_200, 6);
    // Exits alone pass the 32,000 ETH staked on day 0, but not what is staked along the way
    expect(stakeAfter(3200, 4000, 10)).toBeCloseTo(24_000, 6);
    expect(stakeAfter(4000, 3200, 10)).toBeCloseTo(40_000, 6);
    expect(stakeAfter(0, 4000, 10)).toBe(0);
  });

  it('still merges an address of two validators after some of their stake exits', () => {
    const groups = [
      ...Array.from({ length: 20 }, (_, i) => group(`o${i}`, 1000, 2048)),
      ...Array.from({ length: 1000 }, () => group('unknown', 2, 32)),
    ];
    const { validators } = simulate(
      input(groups, { exitedPerDay: 10_000 }),
      params({ days: 1, othersChance: 1 }),
      BY_ORGANISATION
    );
    const left = 1 - 10_000 / (20_000 * 2048 + 64_000);
    expect(validators.median).toBeCloseTo(20_000 * left + 1000, 6);
  });

  it('consolidates addresses of two validators at their pace after some of their stake exits', () => {
    const paces = [{ organisation: 'a', operatorOrganisation: 'a', consolidatingEth: 1e6 }];
    const { validators } = simulate(
      input([group('a', 2, 32), group('b', 100, 2048)], { paces, exitedPerDay: 2000 }),
      params({ days: 1 }),
      BY_ORGANISATION
    );
    expect(validators.median).toBeCloseTo(100 * (1 - 2000 / (64 + 204_800)) + 1, 6);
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
    expect(split.holders.map(h => h.entity)).toEqual(['lido/1/1']);
    expect(split.validators.median).toBe(2 + 256 + 256);
    expect(simulate(input(groups), params({ splitLido: true }), BY_OPERATOR).holders[0]?.entity).toBe('lido');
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
    expect(validators.median).toBe(13_600);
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
    consolidations: [{ organisation: 'a', operator_organisation: 'a', consolidated_effective_balance: 200 * GWEI }],
    requestedPerDay: 500,
    depositedPerDay: 0,
    exitedPerDay: 0,
    ...more,
  });

  it('takes exiting validators out, moves queued consolidations to their targets, and leaves 0x00 validators behind', () => {
    const { groups, paces } = simulationInput(rows());
    expect(groups.map(({ seed: _, ...g }) => g)).toEqual([
      expect.objectContaining({
        organisation: 'a',
        smallCount: 70,
        smallEth: 70 * 32,
        largeEth: [2048, 2048, 600],
        arrivingEth: 0,
      }),
      expect.objectContaining({ organisation: 'b', smallCount: 0, largeEth: [1000, 48], arrivingEth: 800 }),
      expect.objectContaining({ organisation: 'new', smallCount: 0, largeEth: [], arrivingEth: 2000 }),
      // Six validators of `a` are at addresses too small to list, and two of them are exiting
      expect.objectContaining({ organisation: 'a', oneAddress: false, smallCount: 4, smallEth: 4 * 32 }),
    ]);
    expect(paces).toContainEqual({ organisation: 'a', operatorOrganisation: 'a', consolidatingEth: 500 });

    const settled = simulate(input(groups), params(), BY_ORGANISATION);
    // b's validator fills up with what consolidates into it, and each deposit becomes a validator
    expect(settled.smallestSeatEth.median).toBe(32);
    expect(settled.validators.median).toBe(70 + 3 + 2 + 1 + 4);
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
      simulationInput(waiting(count, eth)).groups.map(g => [g.largeEth.length, g.largeEth[0] ?? 0, g.arrivingEth]);
    expect(started(117, 3744)).toEqual([[117, 32, 0]]);
    expect(started(2, 90)).toEqual([[2, 45, 0]]);
    expect(started(40, 40)).toEqual([[1, 32, 8]]);
    expect(started(1, 2000)).toEqual([[0, 0, 2000]]);
    expect(started(3, 3)).toEqual([]);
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
