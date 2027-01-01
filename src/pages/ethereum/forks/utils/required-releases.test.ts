import { describe, expect, it } from 'vitest';
import type { VersionCount } from '@/pages/ethereum/clients/utils/client-versions';
import {
  formatUpdatedShare,
  getRequiredRelease,
  getRequiredReleases,
  missedSlots,
  releaseState,
  summariseReadiness,
  type RequiredRelease,
} from './required-releases';

const HOUR = 3600;
const DAY = 24 * HOUR;
/** 2026-12-29 00:00 UTC */
const TO = 1798502400;

const RELEASE: Pick<RequiredRelease, 'minVersions' | 'exceptions'> = {
  minVersions: { lighthouse: 'v9.0.0', prysm: 'v7.5.0', lodestar: 'v2.1.1', silver: 'v0.1.0-alpha.33' },
  exceptions: { lodestar: { 'v2.1.0': 'unknown', 'v2.1.0-rc.2': 'updated' } },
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
  it.each([
    ['mainnet', 501248],
    ['hoodi', 148672],
    ['sepolia', 373880],
  ])('gives %s its own epoch, and nothing to a network the release does not activate on', (name, epoch) => {
    expect(getRequiredReleases({ name })).toContainEqual(expect.objectContaining({ slug: 'eip-8560', epoch }));
    expect(getRequiredReleases({ name: 'glamsterdam-devnet-8' })).toEqual([]);
  });
});

describe('getRequiredRelease', () => {
  it('finds a release by its URL slug in any case, on its own networks only', () => {
    expect(getRequiredRelease({ name: 'mainnet' }, 'EIP-8560')?.slug).toBe('eip-8560');
    expect(getRequiredRelease({ name: 'mainnet' }, 'eip-1')).toBeUndefined();
    expect(getRequiredRelease({ name: 'glamsterdam-devnet-8' }, 'eip-8560')).toBeUndefined();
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
    ['a pre-release that applies the change', { client: 'lodestar', version: 'v2.1.0-rc.2' }, 'updated'],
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

describe('missedSlots', () => {
  it('gives the part of the slots without a block, over the hours there are, once it is enough to matter', () => {
    const hours = (count: number): VersionCount[] => [blocks({ count }), blocks({ time: TO - 5 * HOUR, count })];
    expect(missedSlots(hours(255))).toBeCloseTo(0.15);
    expect(missedSlots(hours(297))).toBeUndefined();
    expect(missedSlots([])).toBeUndefined();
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

describe('formatUpdatedShare', () => {
  it('never reads as half before it is', () => {
    expect([0.4949, 0.495, 0.49999].map(share => formatUpdatedShare(share, 0))).toEqual(['49%', '49%', '49%']);
    expect([0.4994, 0.4996, 0.49999].map(share => formatUpdatedShare(share))).toEqual(['49.9%', '49.9%', '49.9%']);
  });

  it('rounds as usual elsewhere', () => {
    expect([0.004, 0.276, 0.5, 0.505].map(share => formatUpdatedShare(share, 0))).toEqual(['<1%', '28%', '50%', '51%']);
    expect([0.4984, 0.49849, 0.5, 0.5004].map(share => formatUpdatedShare(share))).toEqual([
      '49.8%',
      '49.8%',
      '50.0%',
      '50.0%',
    ]);
  });
});
