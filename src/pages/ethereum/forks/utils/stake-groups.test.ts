import { describe, expect, it } from 'vitest';
import type { VersionCount } from '@/pages/ethereum/clients/utils/client-versions';
import { groupStake, toStakeCells, withOperators, type StakeGroup } from './stake-groups';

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

describe('groupStake', () => {
  it('gives each client its blocks, largest first, and puts clients without a required version last', () => {
    expect(brief(groupStake(cells, 'client', 'all'))).toEqual([
      ['lighthouse', 60, 0, 0],
      ['prysm', 12, 35, 0],
      [undefined, 0, 0, 105],
    ]);
  });

  it('names the twelve operators with the most stake and counts every other block together', () => {
    // By stake the smallest by blocks comes first
    const groups = groupStake(cells, 'operator', 'all', new Map([['small-11', 0.5]]));
    expect(groups).toHaveLength(13);
    expect(groups[0]).toMatchObject({ id: 'small-11', share: 0.5 });
    expect(brief(groups).at(-1)).toEqual([undefined, 2, 12, 15]);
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
