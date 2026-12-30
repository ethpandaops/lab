import { describe, expect, it } from 'vitest';
import type { VersionCount } from '@/pages/ethereum/clients/utils/client-versions';
import { projectRelease } from './release-projection';
import { getRequiredReleases, type RequiredRelease } from './required-releases';

const HOUR = 3600;
const DAY = 24 * HOUR;
/** 2026-12-30 00:00 UTC, five days before activation */
const TO = 1798588800;
const ACTIVATES_AT = TO + 5 * DAY;

/** Lighthouse closes half of its gap and Prysm a fifth, and half of the push for a required date is left */
const RELEASE: RequiredRelease = {
  ...getRequiredReleases({ name: 'mainnet' })[0]!,
  minVersions: { lighthouse: 'v9.0.0', prysm: 'v7.5.0' },
  projection: {
    first: { on: '2026-12-30', middle: 35, low: 24, high: 47 },
    versions: { lighthouse: 'v9.0.0', prysm: 'v7.5.0' },
    readableFrom: { prysm: 'v7.1.5' },
    checkable: 0.6,
    pace: [
      { at: '2026-12-29T00:00Z', closes: { lighthouse: 0.6, prysm: 0.3 }, low: -0.2, high: 0.3 },
      { at: '2026-12-31T00:00Z', closes: { lighthouse: 0.4, prysm: 0.1 }, low: 0, high: 0.1 },
    ],
    push: { days: 10, middle: 0.1, low: 0, high: 0.1 },
    path: [
      { part: 0, middle: 0, low: 0, high: 0 },
      { part: 1, middle: 1, low: 1, high: 1 },
    ],
  },
};

/** An hour of 300 blocks: half of Lighthouse's 120 updated, none of Prysm's 60, and 120 that can't be told */
const hour = (time: number): VersionCount[] => {
  const row = (client: string, version: string | null, count: number, more = {}): VersionCount => ({
    time,
    day: '',
    status: 'commit_match',
    client,
    version,
    count,
    ...more,
  });
  return [
    row('lighthouse', 'v9.0.0', 60),
    row('lighthouse', 'v8.3.3', 60),
    row('prysm', 'v7.4.0', 60),
    row('unknown', null, 90),
    row('unknown', null, 30, { commit: '53' }),
  ];
};
const rows = Array.from({ length: 48 }, (_, i) => hour(TO - (i + 1) * HOUR)).flat();
const finish = (list = rows, release = RELEASE): number[] | undefined => {
  const last = projectRelease(list, release, TO, ACTIVATES_AT)?.at(-1);
  return last && [last.middle, last.low, last.high].map(share => Number(share.toFixed(4)));
};

describe('projectRelease', () => {
  it('closes each client by its own pace, weighted by blocks, plus the push for the date', () => {
    // Clients: (2 × (0.5 + 0.5 × 0.5) + 0.2) / 3 of the 60% that can be checked
    expect(finish()).toEqual([0.37, 0.28, 0.49]);
  });

  it('starts at the measured share and has a point for each UTC day', () => {
    const points = projectRelease(rows, RELEASE, TO, ACTIVATES_AT)!;
    expect(points[0]).toEqual({ time: TO, middle: 0.2, low: 0.2, high: 0.2 });
    expect(points.map(({ time }) => (time - TO) / DAY)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(points[2]?.middle).toBeCloseTo(0.2 + 0.4 * 0.17);
  });

  it('counts blocks past releases could not be told by as they are, without projecting them', () => {
    const readable = rows.map(row => (row.commit ? { ...row, client: 'prysm', version: 'v7.5.0' } : row));
    expect(finish(readable)).toEqual([0.47, 0.38, 0.59]);
  });

  it('counts a client added to the list as it is', () => {
    const added = { ...RELEASE, minVersions: { ...RELEASE.minVersions, grandine: '3.0.0' } };
    const seen = rows.map(row => (row.commit ? { ...row, client: 'grandine', version: '3.0.0' } : row));
    expect(finish(seen, added)).toEqual([0.47, 0.38, 0.59]);
  });

  it('bridges two missing hours, and gives nothing with more missing or a day without data', () => {
    const without = (from: number, hours: number): VersionCount[] =>
      rows.filter(({ time }) => time < TO - from * HOUR || time >= TO - (from - hours) * HOUR);
    expect(finish(without(6, 2))).toEqual([0.37, 0.28, 0.49]);
    expect(finish(without(6, 3))).toBeUndefined();
    expect(finish(without(40, 24))).toBeUndefined();
  });

  it('gives nothing when the pace no longer fits: another required version, versions unreadable, or activated', () => {
    expect(finish(rows, { ...RELEASE, minVersions: { ...RELEASE.minVersions, prysm: 'v7.5.1' } })).toBeUndefined();
    expect(finish(rows.map(row => (row.client === 'prysm' ? { ...row, version: null } : row)))).toBeUndefined();
    expect(projectRelease(rows, RELEASE, TO, TO)).toBeUndefined();
  });
});
