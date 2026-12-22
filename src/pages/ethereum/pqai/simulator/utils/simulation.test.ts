import { describe, expect, it } from 'vitest';

import type { HolderView } from '@/pages/ethereum/pqai/orbit/constants';

import {
  simulate,
  simulationInput,
  type SimulationInput,
  type SimulationParams,
  type SimulationRows,
  type StakeGroup,
} from './simulation';

const GWEI = 1e9;
const BY_ORGANISATION: HolderView = { by: 'organisation', split: [], splitBy: 'operator_organisation' };
const BY_OPERATOR: HolderView = { by: 'operator_organisation', split: [], splitBy: 'organisation' };

let seed = 0;
/** `count` validators of `eth` each, at an address of their own */
const group = (organisation: string, count: number, eth: number, more: Partial<StakeGroup> = {}): StakeGroup => ({
  seed: ++seed,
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
  ...more,
});
const params = (more: Partial<SimulationParams> = {}): SimulationParams => ({
  days: 0,
  consolidationPace: 1,
  entryPace: 1,
  exitPace: 1,
  mergers: 0,
  mergedShare: 1,
  othersChance: 0,
  maxBalanceEth: 8192,
  coreSize: 6144,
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
    expect(simulate(input(groups.slice(-2)), params({ mergers: 0 }), BY_ORGANISATION).validators.median).toBe(4);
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
      { mergers: 4, othersChance: 0.2 },
      { mergers: 5, othersChance: 0.2 },
      { mergers: 5, othersChance: 0.6 },
      { mergers: 20, othersChance: 1 },
    ].map(validators);
    for (let i = 1; i < steps.length; i++) {
      expect(steps[i]?.every((n, run) => n <= (steps[i - 1]?.[run] ?? 0))).toBe(true);
    }
    expect(new Set(steps[0]).size).toBeGreaterThan(20);
    expect(validators({ mergers: 4, othersChance: 0.2 })).toEqual(steps[0]);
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
    const result = simulate(input(groups), params({ mergers: 10 }), BY_ORGANISATION, 40);
    const width = result.shares.length / 40;
    expect(width).toBe(Math.min(25, result.holders.length));
    const first = Array.from({ length: 40 }, (_, run) => result.shares[run * width] ?? 0).sort((a, b) => a - b);
    expect(((first[19] ?? 0) + (first[20] ?? 0)) / 2).toBeCloseTo(result.holders[0]?.share.median ?? 0, 6);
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
  const rows = (more: Partial<SimulationRows> = {}): SimulationRows => ({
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
      { ...key('0x2', 'b'), consolidation_target_effective_balance: 25 * 32 * GWEI, deposit_amount: 48 * GWEI },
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
      expect.objectContaining({ organisation: 'b', smallCount: 0, largeEth: [1000], arrivingEth: 848 }),
      expect.objectContaining({ organisation: 'new', smallCount: 0, largeEth: [], arrivingEth: 2000 }),
      // Six validators of `a` are at addresses too small to list, and two of them are exiting
      expect.objectContaining({ organisation: 'a', oneAddress: false, smallCount: 4, smallEth: 4 * 32 }),
    ]);
    expect(paces).toContainEqual({ organisation: 'a', operatorOrganisation: 'a', consolidatingEth: 500 });

    const settled = simulate(input(groups), params(), BY_ORGANISATION);
    // b's validator fills up with what arrives, and the deposit for `new` becomes a validator
    expect(settled.smallestSeatEth.median).toBe(32);
    expect(settled.validators.median).toBe(70 + 3 + 1 + 1 + 4);
  });

  it('works without the queues', () => {
    const { groups } = simulationInput(rows({ queues: [] }));
    expect(groups.map(g => [g.organisation, g.smallCount, g.largeEth.length, g.arrivingEth])).toEqual([
      ['a', 100, 4, 0],
      ['b', 0, 1, 0],
      ['a', 6, 0, 0],
    ]);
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
