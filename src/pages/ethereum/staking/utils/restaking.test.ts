import { describe, expect, it } from 'vitest';

import type { IntEigenlayerSlashingEvent } from '@/api/types.gen';

import { NOW_MS } from '@/test-utils/time';

import { balanceChange, isCurrent, slashingEvents } from './restaking';

describe('slashingEvents', () => {
  it('merges the per-strategy rows of one OperatorSlashed event, newest event first', () => {
    const row = (tx: string, logIndex: number, time: number, strategy: string): IntEigenlayerSlashingEvent => ({
      transaction_hash: tx,
      log_index: logIndex,
      event_date_time: time,
      operator: '0xop',
      avs: '0xavs',
      strategy,
      event_name: 'operator_slashed',
    });
    const events = slashingEvents([
      row('0xa', 4, 100, '0xs1'),
      row('0xa', 4, 100, '0xs2'),
      row('0xa', 9, 100, '0xs1'),
      row('0xb', 1, 200, ''),
    ]);
    expect(events.map(e => e.key)).toEqual(['0xb:1', '0xa:4', '0xa:9']);
  });
});

describe('balanceChange', () => {
  const row = (day: string, eth: number): { day_start_date: string; restaked_balance_gwei: number } => ({
    day_start_date: day,
    restaked_balance_gwei: eth * 1e9,
  });

  it('compares the latest day with the day 30 days before, across a month boundary', () => {
    expect(balanceChange([row('2026-11-15', 900), row('2026-11-16', 1_000), row('2026-12-16', 1_250)])).toBe(250);
  });

  it('is unknown without that day', () => {
    expect(balanceChange([row('2026-11-17', 1_000), row('2026-12-16', 1_250)])).toBeNull();
  });
});

describe('isCurrent', () => {
  const day = (offset: number): { day_start_date: string } => ({
    day_start_date: new Date(NOW_MS + offset * 86_400_000).toISOString().slice(0, 10),
  });

  it('holds totals whose last day is today or yesterday', () => {
    expect(isCurrent([day(-3), day(0)], NOW_MS)).toBe(true);
    expect(isCurrent([day(-3), day(-1)], NOW_MS)).toBe(true);
  });

  it('flags totals that stop two or more days back, as a lagging build leaves them', () => {
    expect(isCurrent([day(-3), day(-2)], NOW_MS)).toBe(false);
    expect(isCurrent([], NOW_MS)).toBe(false);
  });
});
