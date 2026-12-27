import { describe, expect, it } from 'vitest';

import {
  addDays,
  historyDays,
  pastOn,
  recordedThrough,
  straysOf,
  type HistoryRows,
  type PastForecast,
} from './history';

const GWEI = 1e9;
const FIRST = '2025-05-14';
/** Every day from the start of the past to a year later, with nothing moving but what `more` says */
const movement = (more: Record<string, Partial<HistoryRows['movement'][number]>> = {}): HistoryRows['movement'] =>
  Array.from({ length: 480 }, (_, i) => addDays('2025-01-30', i)).map(day => ({
    day_start_date: day,
    active_effective_balance: 1e6 * GWEI,
    deposit_amount: 0,
    exit_effective_balance: 0,
    requested_consolidation_effective_balance: 0,
    activated_effective_balances: Array.from({ length: 15 }, () => 0),
    activated_large_effective_balances: Array.from({ length: 15 }, () => 0),
    ...more[day],
  }));
const staker = (
  day: string,
  organisation: string,
  small: number,
  asked = 0,
  queued = 0
): HistoryRows['uptake'][number] => ({
  day_start_date: day,
  organisation,
  operator_organisation: 'x',
  consolidatable_effective_balance: small * GWEI,
  queued_effective_balance: queued * GWEI,
  requested_effective_balance_next_28d: asked * GWEI,
});
const merged = (day: string, organisation: string, eth: number): HistoryRows['consolidations'][number] => ({
  day_start_date: day,
  organisation,
  operator_organisation: 'x',
  consolidated_effective_balance: eth * GWEI,
});
/** One staker with nothing to say on every day the past is cut at */
const quiet = (to: string): HistoryRows['uptake'] => historyDays(to).map(day => staker(day, 'quiet', 5000));

/** Filled from one time to another */
const stretch = (from: string, to: string): HistoryRows['filled'][number] => ({
  position: Date.parse(from) / 1000,
  interval: (Date.parse(to) - Date.parse(from)) / 1000,
});

describe('recordedThrough', () => {
  const rows = {
    uptake: quiet('2026-04-01'),
    movement: movement(),
    consolidations: [],
    filled: [stretch('2020-12-01', '2027-01-01')],
  };

  it('reaches the day asked for when all before it is recorded', () => {
    expect(historyDays('2025-06-11')).toEqual(['2025-05-14', '2025-05-28', '2025-06-11']);
    expect(recordedThrough('2026-04-29', rows)).toBe('2026-04-29');
    expect(recordedThrough('2025-12-24', rows)).toBe('2025-12-24');
  });

  it('stops on the last day that what stakers merged is filled for', () => {
    const through = (...filled: HistoryRows['filled']): string | null =>
      recordedThrough('2026-04-29', { ...rows, filled });
    const start = stretch('2020-12-01', '2026-01-10');
    expect(through(start)).toBe('2026-01-09');
    expect(through(stretch('2020-12-01', '2026-01-10T00:00:01Z'))).toBe('2026-01-10');
    // In any order, with one stretch inside another
    expect(through(stretch('2026-01-10', '2026-02-02'), stretch('2025-12-01', '2025-12-02'), start)).toBe('2026-02-01');
    // What comes after a hole doesn't count, nor does anything without the start
    expect(through(start, stretch('2026-01-11', '2027-01-01'))).toBe('2026-01-09');
    expect(through(stretch('2025-07-01', '2027-01-01'))).toBeNull();
    expect(through()).toBeNull();
  });

  it('stops before the first day missing, or the end of the first stretch missing', () => {
    const without = (day: string): HistoryRows => ({
      ...rows,
      movement: rows.movement.filter(m => m.day_start_date !== day),
    });
    expect(recordedThrough('2026-04-29', without('2026-04-29'))).toBe('2026-04-28');
    expect(recordedThrough('2026-04-29', without('2025-10-10'))).toBe('2025-10-09');
    // The stretch from 15 April is over on 13 May
    expect(recordedThrough('2026-05-12', rows)).toBe('2026-05-12');
    expect(recordedThrough('2026-05-13', rows)).toBe('2026-05-12');
    expect(recordedThrough('2026-05-20', rows)).toBe('2026-05-12');
    expect(recordedThrough('2026-04-29', { ...rows, uptake: [] })).toBeNull();
    expect(recordedThrough('2026-04-29', { ...rows, movement: [] })).toBeNull();
    // The tables fill from the latest day back, so the first days come last
    expect(recordedThrough('2026-04-29', without('2025-02-04'))).toBe('2026-04-29');
    expect(recordedThrough('2026-04-29', without('2025-02-05'))).toBeNull();
    expect(recordedThrough('2026-04-29', without('2025-05-14'))).toBeNull();
  });
});

describe('pastOn', () => {
  it('says what stakers in each position merged over the stretches that were over', () => {
    const uptake = [
      staker(FIRST, 'a', 4000, 1000),
      staker(FIRST, 'b', 4000, 9000),
      staker(FIRST, 'c', 4000, 2, 0),
      staker(FIRST, 'd', 4000, 1000, 800),
      staker(FIRST, 'e', 4000, 3000, 30),
      staker(FIRST, 'small', 1999, 1000),
      staker('2025-05-28', 'a', 3000, 0),
    ];
    const consolidations = [
      merged('2025-04-17', 'b', 500),
      merged('2025-04-16', 'c', 500),
      merged('2025-04-16', 'e', 60),
      merged('2025-05-15', 'a', 1000),
      merged('2025-05-15', 'a', 0),
    ];
    const on = (day: string): unknown => pastOn(day, { uptake, movement: movement(), consolidations }).mergeHistory;
    // b merged in the four weeks before, and d has stake in the queue. c and e stopped a day earlier, e with some queued
    const first = { merging: [0, 0.25, 1], paused: [0, 0.001, 0.75], near: [0], untouched: [0, 0.25] };
    expect(on('2025-06-11')).toEqual([first]);
    expect(on('2025-06-10')).toEqual([]);
    expect(on('2025-06-25')).toEqual([first, { merging: [1], paused: [0], near: [0], untouched: [0] }]);
  });

  it('takes the sizes of new stake from the 90 days up to two weeks before, on the days the past is cut at', () => {
    const day = '2025-10-01';
    const activated = (at: number, eth: number): number[] => Array.from({ length: 15 }, (_, i) => (i === at ? eth : 0));
    const share = (cut: number, at: number, asked = day): number =>
      pastOn(asked, {
        uptake: quiet(day),
        consolidations: [],
        movement: movement({
          [addDays(day, -28)]: { activated_effective_balances: activated(3, 100) },
          [addDays(day, -cut)]: {
            activated_effective_balances: activated(at, 100),
            activated_large_effective_balances: activated(at, 100),
          },
        }),
      }).largeDeposits;
    expect(share(14, 0)).toBe(0.5);
    expect(share(14, 13)).toBe(0.5);
    // Those activated 14 days before a cut were on the one before it
    expect(share(14, 14)).toBe(0);
    expect(share(13, 0)).toBe(0);
    expect(share(98, 5)).toBe(0.5);
    expect(share(98, 6)).toBe(0);
    // Between two cuts it stays that of the one before
    expect(share(14, 0, addDays(day, 13))).toBe(0.5);
    expect(share(1, 0, addDays(day, 13))).toBe(0);
  });

  it('only counts exits since Electra, and says how far off past forecasts were', () => {
    const day = '2025-07-12';
    const end = '2025-07-09';
    const { deposited, exited, forecasts } = pastOn(day, {
      uptake: quiet(day),
      consolidations: [],
      movement: movement({
        '2025-05-06': { exit_effective_balance: 7300 * GWEI },
        '2025-05-07': { exit_effective_balance: 7300 * GWEI },
        '2025-05-15': { exit_effective_balance: 5600 * GWEI, requested_consolidation_effective_balance: 64 * GWEI },
        [FIRST]: { active_effective_balance: 2e6 * GWEI, deposit_amount: 4500 * GWEI },
        [end]: {
          exit_effective_balance: 5600 * GWEI,
          requested_consolidation_effective_balance: 32 * GWEI,
          deposit_amount: 8400 * GWEI,
        },
        '2025-07-11': { deposit_amount: 90_000 * GWEI },
        '2025-07-13': { exit_effective_balance: 9e6 * GWEI, deposit_amount: 9e6 * GWEI },
      }),
    });
    expect(exited).toEqual({ lastMonth: 5600 / 30, expected: (5600 / 30 + 18_500 / 365) / 2 });
    expect(deposited).toEqual({ lastMonth: 98_400 / 30, expected: 102_900 / 90 });
    expect(forecasts).toHaveLength(1);
    // Halfway between 7,300 ETH over the month and over the year, against 11,200 over the 56 days
    const expected = (7300 / 30 + 7300 / 365) / 2;
    expect(forecasts[0]).toMatchObject({ days: 56, merged: 96, mergeHistory: [] });
    expect(forecasts[0]?.exits).toBeCloseTo(Math.abs(200 - expected) / 2e6, 12);
    // 4,500 ETH over the 90 days up to the start, against 8,400 over the 56 days after it
    expect(forecasts[0]?.deposits).toBeCloseTo((150 - 50) / 2e6, 12);
  });
});

describe('straysOf', () => {
  const nothing = { merging: [9], paused: [9], near: [9], untouched: [9] };
  const forecast = (more: Partial<PastForecast>): PastForecast => ({
    stakers: [{ organisation: 'a', operatorOrganisation: 'x', smallEth: 8000, recentEth: 0, mergedEth: 0 }],
    mergeHistory: [{ ...nothing, untouched: [0, 0.5, 0.5, 0.5] }],
    days: 28,
    merged: 4000,
    deposits: 0,
    exits: 0,
    ...more,
  });
  const many = (count: number, more: (i: number) => Partial<PastForecast>): PastForecast[] =>
    Array.from({ length: count }, (_, i) => forecast(more(i)));

  it('takes what nine in ten forecasts were within, once ten were over', () => {
    const off = (i: number): Partial<PastForecast> => ({
      deposits: i / 1000,
      exits: (10 - i) / 1000,
      merged: 4000 * (i + 1),
    });
    expect(straysOf(many(9, off))).toBeNull();
    expect(straysOf(many(11, off))).toEqual({ deposits: 0.009, exits: 0.009, merging: 10 });
  });

  it('counts merging too little like too much, and not at all where none was expected', () => {
    expect(straysOf(many(10, () => ({ merged: 1000 })))?.merging).toBe(4);
    expect(straysOf(many(20, i => (i < 10 ? { merged: 8000 } : { mergeHistory: [nothing], merged: 1 })))?.merging).toBe(
      2
    );
    expect(straysOf(many(10, () => ({ merged: 0 })))?.merging).toBe(4000);
  });
});
