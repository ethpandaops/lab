import { describe, expect, it } from 'vitest';

import type { FctValidatorTopNByAttributionDaily } from '@/api/types.gen';
import type { HolderView } from '@/pages/ethereum/post-quantum/orbit/constants';

import {
  coreDays,
  crossings,
  currentRulesNeeded,
  holderTotals,
  isAggregate,
  rankEntities,
  roleSummaries,
  splittableHolders,
  type CoreEntity,
} from './core';

const GWEI = 1e9;
const row = (
  day: string,
  organisation: string,
  operator: string,
  seats: number,
  eth: number,
  totals = { coreEth: 1000, networkEth: 5000, minEth: 10 }
): FctValidatorTopNByAttributionDaily => ({
  day_start_date: day,
  epoch: 1,
  top_n: 6144,
  organisation,
  operator_organisation: operator,
  validator_count: seats,
  effective_balance: eth * GWEI,
  top_n_effective_balance: totals.coreEth * GWEI,
  network_effective_balance: totals.networkEth * GWEI,
  min_effective_balance: totals.minEth * GWEI,
});
const entity = (name: string, coreEth: number): CoreEntity => ({
  entity: name,
  seats: 1,
  coreEth,
  total: null,
});

const BY_ORGANISATION: HolderView = { by: 'organisation', split: [], splitBy: 'operator_organisation' };
const LIDO_SPLIT: HolderView = { ...BY_ORGANISATION, split: ['lido'] };
const BY_OPERATOR: HolderView = { by: 'operator_organisation', split: [], splitBy: 'operator' };

describe('coreDays', () => {
  const zeros = { coreEth: 0, networkEth: 0, minEth: 0 };
  const rows = [
    row('2026-12-14', 'whale_0xdead', 'unknown', 0, 0, zeros),
    row('2026-12-14', 'lido', 'p2p', 2, 200),
    row('2026-12-14', 'bitmine', 'mavan', 2, 200),
    row('2026-12-14', 'bitmine', 'staked', 1, 100),
    row('2026-12-14', 'lido', 'figment', 1, 60),
    row('2026-12-14', 'figment', 'figment', 1, 40),
    row('2026-12-14', 'lido', 'unknown', 1, 30),
    row('2026-12-14', 'unknown', 'unknown', 1, 20),
    row('2026-12-13', 'bitmine', 'mavan', 3, 300),
  ];

  it('skips rows without seats, takes the day totals from the other rows and sorts days and holders', () => {
    const days = coreDays(rows, BY_ORGANISATION);
    expect(days.map(d => d.day)).toEqual(['2026-12-13', '2026-12-14']);
    const last = days[1];
    expect(last).toMatchObject({ coreEth: 1000, networkEth: 5000, minEth: 10 });
    expect(last?.entities.map(e => [e.entity, e.seats])).toEqual([
      ['bitmine', 3],
      ['lido', 4],
      ['figment', 1],
      ['unknown', 1],
    ]);
  });

  it('counts every Lido operator, unattributed ones included, as Lido', () => {
    const lido = coreDays(rows, BY_ORGANISATION)[1]?.entities.find(e => e.entity === 'lido');
    expect(lido).toEqual({ entity: 'lido', seats: 4, coreEth: 290, total: null });
  });

  it('splits only the chosen holder, keeping its parts apart from holders of the same name and its unattributed part as itself', () => {
    const split = coreDays(rows, LIDO_SPLIT)[1]?.entities.map(e => [e.entity, e.coreEth]);
    expect(split).toEqual([
      ['bitmine', 300],
      ['lido>p2p', 200],
      ['lido>figment', 60],
      ['figment', 40],
      ['lido', 30],
      ['unknown', 20],
    ]);
    expect(isAggregate('lido>p2p')).toBe(false);
  });

  it('counts by another role across every organisation, so one company running keys for several adds up', () => {
    const byOperator = coreDays(rows, BY_OPERATOR)[1]?.entities.map(e => [e.entity, e.seats, e.coreEth]);
    expect(byOperator).toEqual([
      ['mavan', 2, 200],
      ['p2p', 2, 200],
      ['figment', 2, 100],
      ['staked', 1, 100],
      ['unknown', 2, 50],
    ]);
  });

  it("reads only each day's latest snapshot when two were written for the same day", () => {
    const stale = {
      ...row('2026-12-14', 'bitmine', 'mavan', 9, 900, { coreEth: 5000, networkEth: 9000, minEth: 1 }),
      epoch: 0,
    };
    const extra = { ...row('2026-12-14', 'kiln', 'kiln', 1, 50), epoch: 0 };
    const days = coreDays([stale, extra, ...rows], BY_ORGANISATION);
    const last = days.at(-1);
    expect(last).toMatchObject({ coreEth: 1000, networkEth: 5000, minEth: 10 });
    expect(last?.entities.find(e => e.entity === 'bitmine')?.seats).toBe(3);
    expect(last?.entities.some(e => e.entity === 'kiln')).toBe(false);
  });
});

describe('holderTotals', () => {
  const labels = [
    { role: 'organisation', label: 'lido', active_effective_balance: 9000 * GWEI, active_validator_count: 200 },
    { role: 'organisation', label: 'bitmine', active_effective_balance: 4000 * GWEI, active_validator_count: 2 },
  ];
  const pairs = [
    {
      organisation: 'lido',
      operator_organisation: 'p2p',
      active_effective_balance: 600 * GWEI,
      active_validator_count: 10,
    },
    {
      organisation: 'lido',
      operator_organisation: 'p2p',
      active_effective_balance: 400 * GWEI,
      active_validator_count: 5,
    },
    {
      organisation: 'p2p',
      operator_organisation: 'p2p',
      active_effective_balance: 50 * GWEI,
      active_validator_count: 1,
    },
    { organisation: 'lido', operator_organisation: '', active_effective_balance: 70 * GWEI, active_validator_count: 2 },
  ];

  it("takes each holder's stake from its label, and a split holder's parts and remainder from the pairs", () => {
    const totals = holderTotals(labels, pairs, LIDO_SPLIT);
    expect(Object.fromEntries(totals)).toEqual({
      lido: { eth: 70, validators: 2 },
      bitmine: { eth: 4000, validators: 2 },
      'lido>p2p': { eth: 1000, validators: 15 },
    });
  });

  it('reads only the labels of the role counted by', () => {
    expect(holderTotals(labels, [], BY_OPERATOR).size).toBe(0);
  });
});

describe('splittableHolders', () => {
  it('offers only holders the second role divides into two or more named parts, largest first', () => {
    const rows = [
      row('2026-12-14', 'bitmine', 'mavan', 2, 400),
      row('2026-12-14', 'bitmine', 'staked', 1, 300),
      row('2026-12-14', 'binance', 'binance', 3, 600),
      row('2026-12-14', 'lido', 'p2p', 1, 100),
      row('2026-12-14', 'lido', 'figment', 1, 100),
      row('2026-12-14', 'lido', 'unknown', 1, 100),
      row('2026-12-14', 'etherfi', 'unknown', 1, 50),
      row('2026-12-14', 'etherfi', 'kiln', 1, 50),
      row('2026-12-13', 'binance', 'kiln', 1, 50),
    ];
    expect(splittableHolders(rows, 'organisation', 'operator_organisation', 6)).toEqual(['bitmine', 'lido']);
    expect(splittableHolders(rows, 'organisation', 'operator_organisation', 1)).toEqual(['bitmine']);
  });
});

describe('roleSummaries', () => {
  it("gives each role's named share of the latest core and the holders it takes to pass each threshold", () => {
    const rows = [
      row('2026-12-14', 'lido', 'p2p', 2, 350),
      row('2026-12-14', 'lido', 'figment', 2, 250),
      row('2026-12-14', 'bitmine', 'mavan', 1, 300),
      row('2026-12-14', 'unknown', 'unknown', 1, 100),
      { ...row('2026-12-14', 'unknown', 'unknown', 9, 900), epoch: 0 },
      row('2026-12-13', 'bitmine', 'mavan', 9, 900),
    ];
    const roles = roleSummaries(rows);
    expect(roles.organisation.named).toBeCloseTo(0.9);
    expect(roles.organisation.needed).toEqual([1, 1, 2]);
    expect(roles.operator_organisation.needed).toEqual([1, 2, 3]);
    expect(Object.keys(roles)).toEqual(['organisation', 'operator_organisation']);
  });
});

describe('currentRulesNeeded', () => {
  it('ranks every named holder by whole stake against all stake, those with no core seats included', () => {
    const totals = new Map([
      ['in-core', { eth: 300, validators: 1 }],
      ['unknown', { eth: 5000, validators: 1 }],
      ['no-core-seats', { eth: 250, validators: 1 }],
      ['small', { eth: 200, validators: 1 }],
    ]);
    expect(currentRulesNeeded(totals, 1000)).toEqual([2, 2, 3]);
    expect(currentRulesNeeded(totals, 10_000)).toEqual([null, null, null]);
    expect(currentRulesNeeded(new Map(), 1000)).toBeNull();
  });
});

describe('crossings', () => {
  it('needs more than a third and a half, but two thirds exactly is enough', () => {
    const [third, , twoThirds] = crossings([entity('z', 100), entity('x', 100), entity('y', 100)], 300);
    expect(third?.entities?.map(e => e.entity)).toEqual(['x', 'y']);
    expect(twoThirds?.entities?.map(e => e.entity)).toEqual(['x', 'y']);
    const half = crossings([entity('p', 150), entity('q', 150)], 300)[1];
    expect(half?.entities?.map(e => e.entity)).toEqual(['p', 'q']);
  });

  it('never counts unattributed validators or solo stakers towards a threshold, but keeps their stake in the total', () => {
    const [third, , twoThirds] = crossings(
      [entity('unknown', 500), entity('solo_stakers', 100), entity('a', 300), entity('b', 100)],
      1000
    );
    expect(third?.entities?.map(e => e.entity)).toEqual(['a', 'b']);
    expect(twoThirds).toMatchObject({ entities: null, share: 0.4 });
  });
});

describe('rankEntities', () => {
  it('runs the share down named entities only and marks each threshold on the row that passes it', () => {
    const ranked = rankEntities([entity('b', 200), entity('unknown', 300), entity('a', 400), entity('c', 100)], 1000);
    expect(ranked.map(r => [r.entity, r.rank, r.cumulativeShare, r.crosses.map(t => t.label)])).toEqual([
      ['a', 1, 0.4, ['⅓']],
      ['unknown', null, null, []],
      ['b', 2, 0.6, ['½']],
      ['c', 3, 0.7, ['⅔']],
    ]);
  });
});
