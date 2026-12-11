import { describe, expect, it } from 'vitest';

import type { Network } from '@/hooks/useConfig';
import { NOW_MS } from '@/test-utils/time';
import {
  glamsterdamActivation,
  glamsterdamSpan,
  lastCompleteDays,
  percentOf,
  shiftDay,
  spanDays,
  tracedDays,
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
