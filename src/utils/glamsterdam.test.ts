import { describe, expect, it } from 'vitest';

import type { Network } from '@/hooks/useConfig';
import { NOW_MS } from '@/test-utils/time';
import { glamsterdamActivation, lastCompleteDays, shiftDay, sinceFork, spanDays } from './glamsterdam';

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

  it('starts the day after the fork', () => {
    expect(sinceFork({ epoch: 0, timestamp: 0, day: '2026-09-20' }, NOW_MS)).toEqual({
      from: '2026-09-21',
      to: '2026-09-25',
    });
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
