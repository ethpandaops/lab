import { describe, expect, it } from 'vitest';

import type { Network } from '@/hooks/useConfig';
import { NOW_MS } from '@/test-utils/time';
import {
  bucketAxis,
  bucketLabel,
  glamsterdamActivation,
  glamsterdamHourSpan,
  glamsterdamSpan,
  hourBounds,
  hourKey,
  hourSpan,
  lastCompleteDays,
  percentOf,
  rowBucket,
  shiftDay,
  spanBuckets,
  spanDays,
  spanLabel,
  splitBlocks,
  tracedDays,
  withoutNewestHour,
  type GlamsterdamActivation,
} from './glamsterdam';

const sepolia = {
  name: 'sepolia',
  genesis_time: 1655733600,
  forks: { consensus: { gloas: { epoch: 353024, timestamp: 1791294816 } } },
} as unknown as Network;

describe('glamsterdamActivation', () => {
  it('reads the Gloas fork and its UTC day', () => {
    expect(glamsterdamActivation(sepolia)).toEqual({ epoch: 353024, timestamp: 1791294816, day: '2026-10-06' });
  });

  it('derives the time from the epoch when the config has none', () => {
    const network = { ...sepolia, forks: { consensus: { gloas: { epoch: 10 } } } } as unknown as Network;
    expect(glamsterdamActivation(network)?.timestamp).toBe(1655733600 + 10 * 384);
  });

  it('is null when the network has not scheduled Glamsterdam', () => {
    expect(glamsterdamActivation({ ...sepolia, forks: { consensus: {} } } as unknown as Network)).toBeNull();
    expect(glamsterdamActivation(undefined)).toBeNull();
  });
});

describe('day spans', () => {
  // NOW_MS is 2026-09-26 12:00 UTC, so yesterday is Sep 25
  it('ends the last complete days yesterday', () => {
    expect(lastCompleteDays(7, undefined, NOW_MS)).toEqual({ from: '2026-09-19', to: '2026-09-25' });
  });

  it('starts no earlier than the floor', () => {
    expect(lastCompleteDays(30, '2026-09-22', NOW_MS)).toEqual({ from: '2026-09-22', to: '2026-09-25' });
  });

  it('shifts across month ends and lists every day', () => {
    expect(shiftDay('2026-10-30', 3)).toBe('2026-11-02');
    expect(shiftDay('2026-10-01', -1)).toBe('2026-09-30');
    expect(spanDays({ from: '2026-09-29', to: '2026-10-02' })).toEqual([
      '2026-09-29',
      '2026-09-30',
      '2026-10-01',
      '2026-10-02',
    ]);
  });
});

describe('glamsterdamSpan', () => {
  // NOW_MS is 2026-09-26 12:00 UTC, so the last complete day is Sep 25
  const fork = (day: string): GlamsterdamActivation => ({
    epoch: 0,
    timestamp: Date.parse(`${day}T13:53:36Z`) / 1000,
    day,
  });

  it('leaves out the fork day in every window, so All is never shorter than a fixed window', () => {
    const activation = fork('2026-09-10');
    expect(glamsterdamSpan('all', activation, NOW_MS)).toEqual({ from: '2026-09-11', to: '2026-09-25' });
    expect(glamsterdamSpan('90d', activation, NOW_MS)).toEqual({ from: '2026-09-11', to: '2026-09-25' });
    expect(glamsterdamSpan('7d', activation, NOW_MS)).toEqual({ from: '2026-09-19', to: '2026-09-25' });
  });

  it('is null until a complete day after the fork has ended', () => {
    // Forked yesterday, today, or not yet: no day after the fork has ended
    for (const day of ['2026-09-25', '2026-09-26', '2026-12-15']) {
      expect(glamsterdamSpan('all', fork(day), NOW_MS)).toBeNull();
      expect(glamsterdamSpan('30d', fork(day), NOW_MS)).toBeNull();
    }
    expect(glamsterdamSpan('7d', fork('2026-09-24'), NOW_MS)).toEqual({ from: '2026-09-25', to: '2026-09-25' });
  });
});

describe('percentOf', () => {
  it('is null without a whole', () => {
    expect(percentOf(15_360, 100_000)).toBe(15.36);
    expect(percentOf(1, 0)).toBeNull();
    expect(percentOf(undefined, 10)).toBe(0);
  });
});

describe('tracedDays', () => {
  const days = ['2026-10-16', '2026-10-17', '2026-10-18', '2026-10-19', '2026-10-20'];
  const counts = (entries: [string, number][]): Map<string, number> => new Map(entries);

  it('starts at the first day with data and leaves out a partly traced first day', () => {
    const blocks = counts([
      ['2026-10-18', 2490],
      ['2026-10-19', 7092],
      ['2026-10-20', 7137],
    ]);
    expect(tracedDays(days, blocks)).toEqual(['2026-10-19', '2026-10-20']);
  });

  it('keeps a first day with most of its blocks, and a short day the range opens on', () => {
    expect(
      tracedDays(
        days,
        counts([
          ['2026-10-18', 6400],
          ['2026-10-19', 7092],
          ['2026-10-20', 7137],
        ])
      )
    ).toEqual(days.slice(2));
    expect(tracedDays(days, counts(days.map((day, i) => [day, i === 0 ? 2000 : 7100])))).toEqual(days);
  });

  it('keeps a lone day and returns nothing without data', () => {
    expect(tracedDays(days, counts([['2026-10-20', 100]]))).toEqual(['2026-10-20']);
    expect(tracedDays(days, counts([]))).toEqual([]);
  });
});

describe('hour buckets', () => {
  // NOW_MS is 2026-09-26 12:00 UTC, so the last complete hour is 11:00
  const at = (iso: string): number => Date.parse(iso) / 1000;

  it("spans the complete hours from the fork's hour, at most a week of them", () => {
    const fork = { epoch: 0, timestamp: at('2026-09-26T08:12:24Z'), day: '2026-09-26' };
    expect(glamsterdamHourSpan(fork, NOW_MS)).toEqual({ from: '2026-09-26T08:00', to: '2026-09-26T11:00' });
    const old = { ...fork, timestamp: at('2026-09-01T08:12:24Z'), day: '2026-09-01' };
    const week = glamsterdamHourSpan(old, NOW_MS);
    expect(week).toEqual({ from: '2026-09-19T12:00', to: '2026-09-26T11:00' });
    expect(week && spanBuckets(week)).toHaveLength(168);
  });

  it('ends at the last complete hour and is null before one has ended', () => {
    expect(hourSpan(at('2026-09-26T10:59:59Z'), at('2026-09-30T00:00:00Z'), NOW_MS)).toEqual({
      from: '2026-09-26T10:00',
      to: '2026-09-26T11:00',
    });
    expect(hourSpan(at('2026-09-26T12:00:00Z'), Infinity, NOW_MS)).toBeNull();
  });

  it('lists hours across midnight and labels hours and days apart', () => {
    const span = { from: '2026-09-25T22:00', to: '2026-09-26T01:00' };
    expect(spanBuckets(span)).toEqual(['2026-09-25T22:00', '2026-09-25T23:00', '2026-09-26T00:00', '2026-09-26T01:00']);
    expect(spanBuckets({ from: '2026-09-25', to: '2026-09-26' })).toEqual(['2026-09-25', '2026-09-26']);
    expect(bucketLabel('2026-09-26T01:00')).toBe('Sep 26 01:00');
    expect(spanLabel(span)).toBe('Sep 25 22:00 to Sep 26 01:00 UTC');
    expect(spanLabel({ from: '2026-09-26T01:00', to: '2026-09-26T01:00' })).toBe('Sep 26 01:00 UTC');
    expect(spanLabel({ from: '2026-09-25', to: '2026-09-26' })).toBe("Sep 25 '26 to Sep 26 '26");
  });

  it('labels hours by their UTC day on the axis, so ticks fall on days, and names the hour in the tooltip', () => {
    expect(bucketAxis(['2026-09-25T23:00', '2026-09-26T00:00'])).toEqual({
      labels: ["Sep 25 '26", "Sep 26 '26"],
      tooltipLabels: ['Sep 25 23:00 UTC', 'Sep 26 00:00 UTC'],
    });
    expect(bucketAxis(['2026-09-25'])).toEqual({ labels: ["Sep 25 '26"], tooltipLabels: undefined });
  });

  it('keys rows by day or by hour', () => {
    expect(rowBucket({ day_start_date: '2026-09-25' })).toBe('2026-09-25');
    expect(rowBucket({ hour_start_date_time: at('2026-09-25T23:00:00Z') })).toBe('2026-09-25T23:00');
    expect(hourKey(at('2026-09-25T23:59:59Z'))).toBe('2026-09-25T23:00');
  });

  it("reads through the hour in progress and drops each table's newest hour, the one that can be short", () => {
    const span = { from: '2026-09-26T09:00', to: '2026-09-26T11:00' };
    expect(hourBounds(span)).toEqual({
      hour_start_date_time_gte: at('2026-09-26T09:00:00Z'),
      hour_start_date_time_lte: at('2026-09-26T12:00:00Z'),
    });
    const rows = ['09', '10', '11', '12'].map(h => ({ hour_start_date_time: at(`2026-09-26T${h}:00:00Z`) }));
    expect(withoutNewestHour(rows).map(rowBucket)).toEqual([
      '2026-09-26T09:00',
      '2026-09-26T10:00',
      '2026-09-26T11:00',
    ]);
    expect(withoutNewestHour(rows.slice(0, 2)).map(rowBucket)).toEqual(['2026-09-26T09:00']);
    expect(withoutNewestHour([])).toEqual([]);
  });
});

describe('splitBlocks', () => {
  it('counts only the blocks with a gas split', () => {
    expect(splitBlocks({ block_count: 7_200, no_split_block_count: 7_100 })).toBe(100);
    expect(splitBlocks(undefined)).toBe(0);
  });
});
