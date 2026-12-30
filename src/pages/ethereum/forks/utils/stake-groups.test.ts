import { describe, expect, it } from 'vitest';
import type { VersionCount } from '@/pages/ethereum/clients/utils/client-versions';
import type { TrendPoint } from './required-releases';
import { buildUp, dayEnds, groupStake, holderOf, toStakeCells, withOperators, type StakeGroup } from './stake-groups';

const RELEASE = { minVersions: { lighthouse: 'v9.0.0', prysm: 'v7.5.0' } };
const row = (operator: string, client: string, version: string | null, count: number): VersionCount => ({
  time: 0,
  day: '',
  status: version ? 'commit_match' : 'none',
  operator,
  client,
  version,
  count,
});
const cells = toStakeCells(
  [
    row('large', 'lighthouse', 'v9.0.0', 60),
    row('large', 'prysm', 'v7.4.0', 20),
    row('hidden', 'unknown', null, 90),
    row('hidden', 'prysm', 'v7.4.0', 3),
    row('solo_stakers', 'grandine', '3.0.0', 15),
    row('unknown', 'prysm', 'v7.4.0', 12),
    // Operators past the twelve that get a group
    ...Array.from({ length: 12 }, (_, i) => row(`small-${i}`, 'prysm', 'v7.5.0', 1)),
  ],
  RELEASE
);
const brief = (groups: StakeGroup[]): unknown[] =>
  groups.map(({ id, counts: { updated, old, unknown } }) => [id, updated, old, unknown]);

describe('withOperators', () => {
  const at = (time: number, operator: string | undefined, count: number): VersionCount => ({
    ...row(operator ?? '', 'lighthouse', 'v9.0.0', count),
    operator,
    time,
  });

  it('keeps every block clients count, without an operator in hours the operators miss some of', () => {
    const clients = [at(1, undefined, 300), at(2, undefined, 290), at(3, undefined, 310)];
    const { rows, covered } = withOperators(clients, [at(1, 'large', 200), at(1, 'small', 100), at(2, 'large', 150)]);
    expect(rows.map(({ time, operator, count }) => [time, operator, count])).toEqual([
      [1, 'large', 200],
      [1, 'small', 100],
      [2, undefined, 290],
      [3, undefined, 310],
    ]);
    expect(covered).toBeCloseTo(300 / 900);
  });
});

describe('holderOf', () => {
  it('counts an owner split between operators as one, others by who runs them, and by whose they are when no one is known to', () => {
    expect(holderOf('lido', 'galaxy')).toBe('lido');
    expect(holderOf('lido', 'unknown')).toBe('lido');
    expect(holderOf('bitmine', 'staked')).toBe('bitmine');
    expect(holderOf('kraken', 'staked')).toBe('staked');
    expect(holderOf('grayscale', 'coinbase')).toBe('coinbase');
    expect(holderOf('rocket-pool', 'unknown')).toBe('rocket-pool');
    expect(holderOf('solo_stakers', 'unknown')).toBeUndefined();
    expect(holderOf(undefined, undefined)).toBeUndefined();
  });
});

describe('groupStake', () => {
  it('gives each client its blocks, largest first, and puts clients without a required version last', () => {
    expect(brief(groupStake(cells, 'client', 'all'))).toEqual([
      ['lighthouse', 60, 0, 0],
      ['prysm', 12, 35, 0],
      [undefined, 0, 0, 105],
    ]);
  });

  it('names every operator with at least half a percent of stake and counts every other block together', () => {
    const shares = new Map([
      ['small-11', 0.5],
      ['large', 0.005],
      ['hidden', 0.0049],
      ...Array.from({ length: 11 }, (_, i) => [`small-${i}`, 0.01] as const),
    ]);
    const groups = groupStake(cells, 'operator', 'all', shares);
    expect(groups).toHaveLength(14);
    expect(groups[0]).toMatchObject({ id: 'small-11', share: 0.5 });
    expect(brief(groups).slice(-2)).toEqual([
      ['large', 60, 20, 0],
      [undefined, 0, 15, 105],
    ]);
  });

  it('names an operator with enough stake whose validators made no block, and keeps it out of everyone else', () => {
    const shares = new Map([
      ['large', 0.5],
      ['hidden', 0.2],
      ['offline', 0.1],
      ['small-offline', 0.004],
      ['unknown', 0.196],
      ...Array.from({ length: 12 }, (_, i) => [`small-${i}`, 0] as const),
    ]);
    const groups = groupStake(cells, 'operator', 'all', shares);
    expect(brief(groups)).toEqual([
      ['large', 60, 20, 0],
      ['hidden', 0, 3, 90],
      ['offline', 0, 0, 0],
      [undefined, 12, 12, 15],
    ]);
    expect(groups.at(-1)!.share).toBeCloseTo(0.2);
  });

  it('keeps the order for known stake, and tells nothing of a group that hides nearly all it runs', () => {
    const known = groupStake(cells, 'operator', 'known');
    expect(brief(known).slice(0, 2)).toEqual([
      ['hidden', 0, 0, 0],
      ['large', 60, 20, 0],
    ]);
    expect(known.map(({ isHidden }) => isHidden).slice(0, 2)).toEqual([true, false]);
    expect(known.map(({ share }) => share)).toEqual(groupStake(cells, 'operator', 'all').map(({ share }) => share));
    expect(brief(groupStake(cells, 'client', 'known'))).toEqual([
      ['lighthouse', 60, 0, 0],
      ['prysm', 12, 35, 0],
    ]);
  });
});

describe('buildUp', () => {
  const HOUR = 3600;
  const at = (hour: number, operator: string, version: string, count: number): VersionCount => ({
    ...row(operator, 'lighthouse', version, count),
    time: hour * HOUR,
  });
  const trend = (updated: Record<number, number>): TrendPoint[] =>
    Object.entries(updated).map(([hour, count]) => ({
      time: Number(hour) * HOUR,
      counts: { updated: count, old: 100 - count, unknown: 0 },
    }));
  const percents = (points: TrendPoint[], rows: VersionCount[]): unknown[] =>
    buildUp(points, rows, RELEASE, 'operator').map(({ id, shares }) => [
      id,
      ...shares.map(share => Math.round(share * 100)),
    ]);

  it('counts an hour in the 12 windows that cover it, and only updated blocks', () => {
    const rows = [at(0, 'late', 'v8.3.3', 40), at(11, 'late', 'v9.0.0', 10)];
    expect(percents(trend({ 1: 0, 11: 0, 12: 10, 23: 10 }), rows)).toEqual([['late', 0, 0, 10, 10]]);
  });

  it('never falls, and ends at the newest share', () => {
    const rows = [at(0, 'large', 'v9.0.0', 30), at(12, 'large', 'v9.0.0', 20), at(24, 'large', 'v9.0.0', 25)];
    expect(percents(trend({ 12: 30, 24: 20, 36: 28 }), rows)).toEqual([
      ['large', 20, 20, 25],
      [undefined, 0, 0, 3],
    ]);
  });

  it('names at most ten, none too thin to see, and gives the last layer the rest', () => {
    const named = (counts: number[], updated: number): unknown[] =>
      percents(
        trend({ 1: updated }),
        counts.map((count, i) => at(0, `operator-${i}`, 'v9.0.0', count))
      );
    expect(named([0.1, 4, 20], 50)).toEqual([
      ['operator-2', 20],
      ['operator-1', 4],
      [undefined, 26],
    ]);
    expect(
      named(
        Array.from({ length: 11 }, () => 5),
        55
      )
    ).toHaveLength(11);
    expect(
      named(
        Array.from({ length: 11 }, () => 5),
        55
      ).at(-1)
    ).toEqual([undefined, 5]);
  });
});

describe('dayEnds', () => {
  const point = (hour: number): TrendPoint => ({ time: hour * 3600, counts: { updated: 1, old: 1, unknown: 0 } });
  const hours = (count: number): number[] =>
    dayEnds(Array.from({ length: count }, (_, i) => point(i))).map(({ time }) => time / 3600);

  it('keeps each midnight and the newest point, but not the one the trend starts at', () => {
    expect(hours(54)).toEqual([24, 48, 53]);
    expect(hours(49)).toEqual([24, 48]);
    expect(hours(1)).toEqual([0]);
  });
});
