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
    first: {
      on: '2026-12-30',
      all: { middle: 35, low: 24, high: 47 },
      known: { middle: 62, low: 42, high: 82 },
    },
    releasesSince: 'April 2025',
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
  it('gives the numbers of the method the EIP-8560 table comes from, for the blocks of 30 December 00:00 UTC', () => {
    const release = getRequiredReleases({ name: 'mainnet' })[0]!;
    const at = (time: number, client: string, version: string | null, count: number): VersionCount => ({
      time,
      day: '',
      status: 'commit_match',
      client,
      version,
      count,
    });
    const [lately, before] = [TO - HOUR, TO - 13 * HOUR];
    const mainnet = [
      at(lately, 'lighthouse', 'v9.0.0', 335),
      at(lately, 'lighthouse', 'v8.3.3', 514),
      at(lately, 'prysm', 'v7.5.0', 46),
      at(lately, 'prysm', 'v7.4.0', 729),
      at(lately, 'teku', '26.12.1', 117),
      at(lately, 'teku', '26.11.0', 130),
      at(lately, 'nimbus', 'v26.12.1', 7),
      at(lately, 'nimbus', 'v26.10.2', 129),
      at(lately, 'lodestar', 'v2.1.1', 1),
      at(lately, 'lodestar', 'v2.0.0', 25),
      at(lately, 'unknown', null, 1541),
      at(before, 'lighthouse', 'v8.3.3', 2626),
      at(before, 'prysm', 'v7.4.0', 2193),
      at(before, 'teku', '26.11.0', 752),
      at(before, 'nimbus', 'v26.10.2', 491),
      at(before, 'unknown', null, 4664),
    ];
    const percent = projectRelease(mainnet, release, TO, 1799303255)!.map(({ middle, low, high }) =>
      [middle, low, high].map(share => Number((share * 100).toFixed(1)))
    );
    expect(percent.at(-1)).toEqual([35.4, 23.7, 46.7]);
    expect(percent.slice(1, -2).map(day => day.map(Math.round))).toEqual([
      [17, 13, 21],
      [19, 14, 25],
      [23, 15, 29],
      [26, 17, 33],
      [29, 18, 36],
      [30, 19, 39],
      [33, 22, 43],
    ]);
  });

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

  it('leaves versions blocks could not be told by out of the pace', () => {
    const early = rows.map(row =>
      row.commit ? { ...row, client: 'prysm', version: 'v7.1.4', commit: undefined } : row
    );
    expect(finish(early)).toEqual([0.37, 0.28, 0.49]);
  });

  it('never finishes below the share measured now', () => {
    const still = { ...RELEASE.projection!, push: { days: 10, middle: 0, low: 0, high: 0 } };
    const pace = still.pace.map(row => ({ ...row, closes: { lighthouse: 0, prysm: 0 }, high: 0 }));
    const lately = rows.map(row =>
      row.time < TO - 12 * HOUR && row.client === 'lighthouse' ? { ...row, count: 30 } : row
    );
    expect(finish(lately, { ...RELEASE, projection: { ...still, pace } })).toEqual([0.2, 0.1067, 0.2]);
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
