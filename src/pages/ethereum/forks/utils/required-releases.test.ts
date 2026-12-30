import { describe, expect, it } from 'vitest';
import type { FctPeerCountByClClientDaily } from '@/pages/ethereum/clients/api/client-models';
import type { VersionCount } from '@/pages/ethereum/clients/utils/client-versions';
import {
  getRequiredRelease,
  getRequiredReleases,
  releaseState,
  summariseNodes,
  summariseReadiness,
  totalCount,
} from './required-releases';

const HOUR = 3600;
const DAY = 24 * HOUR;
/** 2026-12-29 00:00 UTC */
const TO = 1798502400;

const RELEASE = {
  minVersions: { lighthouse: 'v9.0.0', prysm: 'v7.5.0', lodestar: 'v2.1.1', silver: 'v0.1.0-alpha.33' },
  conditionalVersions: { lodestar: ['v2.1.0'] },
};

const blocks = (fields: Partial<VersionCount>): VersionCount => ({
  time: TO - HOUR,
  day: '2026-12-28',
  version: null,
  status: 'commit_match',
  count: 1,
  ...fields,
});

describe('getRequiredReleases', () => {
  it('gives a network only the releases that activate on it', () => {
    expect(getRequiredReleases({ name: 'mainnet' })).toContainEqual(
      expect.objectContaining({ slug: 'eip-8560', epoch: 501248 })
    );
    expect(getRequiredReleases({ name: 'glamsterdam-devnet-8' })).toEqual([]);
  });
});

describe('getRequiredRelease', () => {
  it('finds a release by its URL slug in any case, on its own networks only', () => {
    expect(getRequiredRelease({ name: 'mainnet' }, 'EIP-8560')?.slug).toBe('eip-8560');
    expect(getRequiredRelease({ name: 'mainnet' }, 'eip-1')).toBeUndefined();
    expect(getRequiredRelease({ name: 'hoodi' }, 'eip-8560')).toBeUndefined();
  });
});

describe('releaseState', () => {
  it.each([
    ['the required version', { client: 'lighthouse', version: 'v9.0.0' }, 'updated'],
    ['a newer version', { client: 'prysm', version: 'v7.5.1' }, 'updated'],
    ['an older release', { client: 'lighthouse', version: 'v8.3.3' }, 'old'],
    ['a pre-release of the required version', { client: 'prysm', version: 'v7.5.0-rc.1' }, 'old'],
    ['a required pre-release', { client: 'silver', version: 'v0.1.0-alpha.33' }, 'updated'],
    ['a pre-release numbered below the required one', { client: 'silver', version: 'v0.1.0-alpha.9' }, 'old'],
    ['a pre-release numbered above the required one', { client: 'silver', version: 'v0.1.0-alpha.100' }, 'updated'],
    ['a version that needs a setting', { client: 'lodestar', version: 'v2.1.0' }, 'unknown'],
    [
      'a development build of an older release',
      { client: 'prysm', version: 'v7.4.0', status: 'commit_untagged' },
      'unknown',
    ],
    ['a client that hides its version', { client: 'prysm', version: null, status: 'commit_short' }, 'unknown'],
    [
      'a custom build of the required version',
      { client: 'prysm', version: null, status: 'commit_unmatched', stated: 'v7.5.0+custom' },
      'updated',
    ],
    [
      'a custom build of an older release',
      { client: 'prysm', version: null, status: 'commit_unmatched', stated: 'v7.3.1+custom' },
      'unknown',
    ],
    [
      'a custom development build',
      { client: 'prysm', version: null, status: 'commit_unmatched', stated: 'v7.5.0-develop+custom' },
      'unknown',
    ],
    [
      'a version that matches no release',
      { client: 'prysm', version: null, status: 'commit_unmatched', stated: 'v7.5.0' },
      'unknown',
    ],
    ['a client without a release yet', { client: 'grandine', version: '2.0.6' }, 'unknown'],
    ['no client', { client: 'unknown', version: null, status: 'none' }, 'unknown'],
  ])('reads %s', (_, row, state) => {
    expect(releaseState({ status: 'commit_match', ...row }, RELEASE)).toBe(state);
  });
});

describe('summariseReadiness', () => {
  const rows = [
    // Before the last 12 hours: all old
    blocks({ time: TO - 13 * HOUR, client: 'lighthouse', version: 'v8.3.3', count: 100 }),
    blocks({ time: TO - 12 * HOUR, client: 'lighthouse', version: 'v9.0.0', count: 10 }),
    blocks({ client: 'lighthouse', version: 'v8.3.3', count: 20 }),
    blocks({ client: 'prysm', version: 'v7.4.0', count: 40 }),
    blocks({ client: 'grandine', version: '2.0.6', count: 5 }),
    blocks({ client: 'unknown', status: 'none', count: 25 }),
    // The window ends before this hour
    blocks({ time: TO, client: 'lighthouse', version: 'v9.0.0', count: 1000 }),
  ];
  const summary = summariseReadiness(rows, RELEASE, TO - 2 * DAY, TO);

  it('counts the last 12 hours, with blocks that name no client as unknown', () => {
    expect(summary.latest).toEqual({ updated: 10, unknown: 30, old: 60 });
  });

  it('splits those blocks by client without losing any', () => {
    expect(summary.clients.map(row => [row.client, totalCount(row.counts)])).toEqual([
      ['prysm', 40],
      ['lighthouse', 30],
      ['lodestar', 0],
      ['silver', 0],
      [undefined, 30],
    ]);
  });

  it('ends the trend on the last 12 hours and gives each point the 12 hours before it', () => {
    expect(summary.trend.at(-1)).toEqual({ time: TO, counts: summary.latest });
    expect(summary.trend.at(-2)).toEqual({ time: TO - HOUR, counts: { updated: 10, unknown: 0, old: 100 } });
  });

  it('gives each hour alone by its end, once it has enough blocks to say something', () => {
    const hours = summariseReadiness(
      [...rows, blocks({ time: TO - HOUR, client: 'lighthouse', version: 'v9.0.0', count: 200 })],
      RELEASE,
      TO - 2 * DAY,
      TO
    ).hours;
    expect(hours).toEqual([{ time: TO, counts: { updated: 200, unknown: 30, old: 60 } }]);
  });
});

describe('summariseNodes', () => {
  const nodes = (fields: Partial<FctPeerCountByClClientDaily>): FctPeerCountByClClientDaily => ({
    day_start_date: '2026-12-28',
    release_status: 'commit_match',
    custody_4_peer_count: 1000,
    ...fields,
  });
  const peers = [
    nodes({ client: 'lighthouse', version: 'v9.0.0', custody_5_8_peer_count: 6, custody_9_127_peer_count: 5 }),
    nodes({
      client: 'lighthouse',
      version: 'v9.0.0+custom',
      release_status: 'version_unmatched',
      custody_5_8_peer_count: 4,
    }),
    nodes({ client: 'lighthouse', version: 'v8.3.3', custody_5_8_peer_count: 40, custody_128_peer_count: 5 }),
    nodes({ client: 'prysm', version: 'v7.4.0', custody_5_8_peer_count: 3 }),
    nodes({ client: 'lodestar', version: '', release_status: 'none', custody_5_8_peer_count: 7 }),
    nodes({ client: 'silver', version: 'v0.0.1', release_status: 'version_unmatched', custody_5_8_peer_count: 9 }),
    // A day with no blocks to weigh it by
    nodes({ day_start_date: '2026-12-20', client: 'lighthouse', version: 'v9.0.0', custody_5_8_peer_count: 1 }),
  ];
  const rows = [
    blocks({ client: 'lighthouse', count: 40 }),
    blocks({ client: 'prysm', count: 20 }),
    blocks({ client: 'lodestar', count: 10 }),
    blocks({ client: 'silver', count: 10 }),
    blocks({ client: 'nimbus', count: 15 }),
    blocks({ client: 'grandine', count: 5 }),
    blocks({ client: 'unknown', status: 'none', count: 300 }),
  ];
  const summary = summariseNodes(peers, rows, RELEASE);

  it("splits each client's share of named blocks by its nodes that can run validators", () => {
    // Lighthouse has 40% of named blocks and 15 of its 60 nodes are updated
    expect(summary.latest.updated).toBeCloseTo(0.1);
    expect(summary.latest.old).toBeCloseTo(0.3 + 0.2);
    expect(summary.latest.unknown).toBeCloseTo(0.4);
  });

  it("can't tell a client whose nodes show no known version or weren't seen", () => {
    const row = (client?: string): unknown => summary.clients.find(entry => entry.client === client)?.counts;
    expect(row('lodestar')).toEqual({ updated: 0, unknown: 0.1, old: 0 });
    expect(row('silver')).toEqual({ updated: 0, unknown: 0.1, old: 0 });
    expect(row(undefined)).toEqual({ updated: 0, unknown: expect.closeTo(0.2), old: 0 });
  });

  it('gives a point only to days with both nodes and blocks', () => {
    expect(summary.trend.map(({ time }) => time)).toEqual([TO - DAY]);
  });
});
