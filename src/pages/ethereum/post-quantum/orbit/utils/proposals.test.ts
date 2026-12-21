import { describe, expect, it } from 'vitest';

import { THRESHOLDS } from '@/pages/ethereum/post-quantum/orbit/constants';
import type { CredentialDay } from '@/pages/ethereum/validators/hooks/useCredentialHistory';

import { crossings, type CoreDay, type CoreEntity } from './core';
import { forkRulesCore, type AddressGroup } from './fork-rules';
import { soloPassing } from './pace';
import { daysUntil, proposalRows, type ProposalBase } from './proposals';

const entity = (name: string, coreEth: number, entityEth: number, validators: number): CoreEntity => ({
  entity: name,
  seats: 1,
  coreEth,
  total: { eth: entityEth, validators },
});
const group = (
  name: string,
  eth: number,
  largeEth: number[],
  validators: number,
  compounding = 1,
  organisation = name
): AddressGroup => ({
  entity: name,
  organisation,
  eth,
  largeEth,
  validators,
  compoundingValidators: compounding,
});

const today: CoreDay = {
  day: '2026-12-14',
  epoch: 0,
  coreEth: 0,
  networkEth: 1_000_000,
  minEth: 0,
  entities: [
    entity('a', 3, 400_000, 200),
    entity('b', 2, 300_000, 150),
    entity('c', 1, 200_000, 100),
    entity('d', 1, 100_000, 50),
  ],
};
const groups = [
  group(
    'a',
    400_000,
    Array.from({ length: 6000 }, () => 2048),
    200
  ),
  group(
    'b',
    300_000,
    Array.from({ length: 6000 }, () => 2000),
    150,
    0
  ),
  group(
    'c',
    200_000,
    Array.from({ length: 6000 }, () => 1900),
    100
  ),
  group(
    'd',
    100_000,
    Array.from({ length: 6000 }, () => 1800),
    50
  ),
];

const ORGANISATIONS = ['a', 'b', 'c', 'd'];

const base = (spans: ProposalBase['spans'] = {}, credentials: CredentialDay[] = []): ProposalBase => ({
  today,
  spans,
  groups,
  organisations: ORGANISATIONS,
  validators: 10_000,
  credentials,
});

describe('proposalRows', () => {
  const rows = proposalRows(base(), [], 0);

  it('lists every proposal at every core size, in order', () => {
    expect(rows.map(r => r.id)).toEqual([
      'today-6144',
      'today-7168',
      'today-8192',
      'top-three-6144',
      'top-three-7168',
      'top-three-8192',
      'every-6144',
      'every-7168',
      'every-8192',
    ]);
  });

  it("ranks today's validators under today's rules", () => {
    const row = rows.find(r => r.id === 'today-6144');
    expect(row?.core.entities.map(e => [e.entity, e.seats])).toEqual([
      ['a', 6000],
      ['b', 144],
    ]);
    expect(row?.top).toEqual({ entity: 'a', share: (6000 * 2048) / (6000 * 2048 + 144 * 2000) });
    expect(row?.needed).toEqual([1, 1, 1]);
  });

  it("merges only addresses with a compounding validator, so b's stake keeps its validators", () => {
    const row = rows.find(r => r.id === 'every-6144');
    const b = row?.core.entities.find(e => e.entity === 'b');
    expect(b?.coreEth).toBe(b ? b.seats * 2000 : NaN);
  });

  it('merges the largest three named holders today under the top-three proposal, and no one else', () => {
    const row = rows.find(r => r.id === 'top-three-6144');
    expect(row?.core.entities.find(e => e.entity === 'a')).toMatchObject({ seats: 49, coreEth: 400_000 });
    const b = row?.core.entities.find(e => e.entity === 'b');
    expect(b?.coreEth).toBe(b ? b.seats * 2000 : NaN);
    const d = row?.core.entities.find(e => e.entity === 'd');
    expect(d).toMatchObject({ seats: 70, coreEth: 70 * 1800 });
  });

  it('picks the largest three from the entities that are not exited', () => {
    const exited = proposalRows(base(), ['a'], 0);
    expect(exited.find(r => r.id === 'top-three-6144')?.mergers).toEqual(['b', 'c', 'd']);
    expect(rows.find(r => r.id === 'top-three-6144')?.mergers).toEqual(['a', 'b', 'c']);
  });

  it('merges by whose the address is, whoever the page counts its validators under', () => {
    const byOperator = [group('op', 20_000, [], 300, 1, 'a'), group('other', 20_000, [], 300, 1, 'z')];
    const row = proposalRows({ ...base(), groups: byOperator }, [], 0).find(r => r.id === 'top-three-6144');
    expect(row?.core.entities.find(e => e.entity === 'op')).toMatchObject({ seats: 3, coreEth: 20_000 });
    expect(row?.mergers).toEqual(['a', 'b', 'c']);
    const other = row?.core.entities.find(e => e.entity === 'other');
    expect(other && other.coreEth / other.seats).toBeCloseTo(20_000 / 300);
  });

  it('takes an exited entity out of every proposal', () => {
    const exited = proposalRows(base(), ['a'], 0);
    expect(exited.every(r => !r.core.entities.some(e => e.entity === 'a'))).toBe(true);
  });
});

describe('proposalRows on a fork date', () => {
  const seats = (name: string, n: number): CoreEntity => ({
    entity: name,
    seats: n,
    coreEth: n * 2048,
    total: { eth: 10_000_000, validators: 5000 },
  });
  const coreDay = (day: string, entities: CoreEntity[]): CoreDay => ({
    day,
    epoch: 0,
    coreEth: entities.reduce((sum, e) => sum + e.coreEth, 0),
    networkEth: 44_000_000,
    minEth: 2048,
    entities,
  });
  const start = coreDay('2026-11-20', [seats('lido', 2000), seats('bitmine', 2500), seats('x', 1644)]);
  const latest = coreDay('2026-12-20', [seats('lido', 2600), seats('bitmine', 2400), seats('x', 1144)]);
  const spans = { 6144: { start, today: latest } };
  const credential = (day: string, compoundingShare: number): CredentialDay => ({
    day,
    epoch: 0,
    byType: {
      '0x00': { count: 0, stakeEth: 0 },
      '0x01': { count: 0, stakeEth: 0 },
      '0x02': { count: 0, stakeEth: compoundingShare * 1_000_000 },
    },
    activeCount: 0,
    totalStakeEth: 1_000_000,
  });
  const growing = [credential('2026-11-20', 0.1), credential('2026-12-20', 0.2)];
  const at = (forkDate: string | null, credentials: CredentialDay[] = []): ReturnType<typeof proposalRows> =>
    proposalRows({ ...base(spans, credentials), today: latest }, [], daysUntil(latest.day, forkDate));
  const afterLatest = (days: number): string =>
    new Date(Date.parse(`${latest.day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

  it('reproduces the recorded core exactly when the fork date picked is the latest day', () => {
    const rows = at(latest.day, growing);
    const noMerges = rows.find(r => r.id === 'today-6144');
    expect(noMerges?.measured).toBe(true);
    expect(noMerges?.core).toMatchObject({ entities: latest.entities, coreEth: latest.coreEth });
    expect(noMerges?.needed).toEqual(crossings(latest.entities, latest.coreEth).map(c => c.entities?.length ?? null));
    const every = rows.find(r => r.id === 'every-6144');
    const totals = latest.entities.map(e => ({ entity: e.entity, validators: 5000 }));
    expect(every?.core).toEqual(
      forkRulesCore(groups, totals, 10_000, {
        coreSize: 6144,
        maxBalanceEth: 8192,
        merge: 'all',
        mergers: [],
        exits: [],
      })
    );
  });

  it('passes half alone on the day the Today chart projects, the first its pace takes lido past 3,072 of 6,144 seats', () => {
    const [, half] = THRESHOLDS;
    const solo = soloPassing(start, latest, 6144, half, 365);
    expect(solo).toMatchObject({ day: 24, entity: 'lido' });
    const day = solo?.day ?? NaN;
    const before = at(afterLatest(day - 1)).find(r => r.id === 'today-6144');
    const on = at(afterLatest(day)).find(r => r.id === 'today-6144');
    expect(before?.needed[1]).toBe(2);
    expect(on?.needed[1]).toBe(1);
    expect(before?.top.share).toBeLessThanOrEqual(0.5);
    expect(on?.top).toMatchObject({ entity: 'lido', share: expect.closeTo((2600 + 24 * 20) / 6144, 12) });
    expect(on?.measured).toBe(false);
  });

  const holderB = (rows: ReturnType<typeof proposalRows>): CoreEntity | undefined =>
    rows.find(r => r.id === 'every-6144')?.core.entities.find(e => e.entity === 'b');

  it('lets only the stake the 0x02 pace adds by the fork date merge, taken evenly from addresses without one', () => {
    const now = holderB(at(null));
    expect(now?.coreEth).toBe(now ? now.seats * 2000 : NaN);
    const later = holderB(at(afterLatest(60), growing));
    expect(later?.seats).toBe(75);
    expect(later?.coreEth).toBeCloseTo(300_000, 3);
  });

  it('moves nothing onto 0x02 when its share is falling', () => {
    const falling = [credential('2026-11-20', 0.2), credential('2026-12-20', 0.1)];
    const later = holderB(at(afterLatest(60), falling));
    expect(later?.coreEth).toBe(later ? later.seats * 2000 : NaN);
  });

  it('takes an exited holder out of a later no-merges core while the rest keep their pace', () => {
    const rows = proposalRows({ ...base(spans), today: latest }, ['bitmine'], 10);
    const noMerges = rows.find(r => r.id === 'today-6144');
    expect(noMerges?.measured).toBe(false);
    expect(noMerges?.core.entities.some(e => e.entity === 'bitmine')).toBe(false);
    expect(noMerges?.core.entities.find(e => e.entity === 'lido')?.seats).toBe(2600 + 10 * 20);
  });
});
