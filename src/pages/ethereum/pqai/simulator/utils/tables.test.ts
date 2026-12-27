import { describe, expect, it } from 'vitest';

import { addDays, historyDays } from './history';
import type { SimulationInput } from './simulation';
import { inputOn, sized, type Tables } from './tables';

const GWEI = 1e9;
/** 100 ETH deposited and 32 asked to merge a day, and one staker that merges a tenth of what it has over each stretch */
const tables: Tables = {
  kinds: { organisation: new Map(), allocator: new Map() },
  addresses: [],
  entities: [],
  queues: [],
  consolidations: ['2026-11-25', '2026-12-23', '2026-12-24'].map(day_start_date => ({
    day_start_date,
    organisation: 'a',
    operator_organisation: 'a',
    consolidated_effective_balance: 32 * GWEI,
  })),
  filled: [{ position: 1_606_824_023, interval: 200_000_000 }],
  uptake: historyDays('2026-11-25').map((day_start_date, i) => ({
    day_start_date,
    organisation: 'a',
    operator_organisation: 'a',
    consolidatable_effective_balance: 5000 * GWEI,
    requested_effective_balance_next_28d: 500 * (i % 2) * GWEI,
  })),
  movement: Array.from({ length: 700 }, (_, i) => ({
    day_start_date: addDays('2025-01-30', i),
    active_effective_balance: 1e6 * GWEI,
    deposit_amount: 100 * GWEI,
    requested_consolidation_effective_balance: 32 * GWEI,
  })),
};

describe('inputOn', () => {
  it('leaves out what stakers did after the day, so an older link never knows what came next', () => {
    const on = (day: string): number[] => {
      const input = inputOn(day, tables);
      return [input?.mergeHistory.length ?? -1, input?.forecasts.length ?? -1];
    };
    // Forecasts of 56 and 126 days ahead, from every two weeks
    expect(on('2026-12-23')).toEqual([41, 39 + 34]);
    expect(on('2026-12-22')).toEqual([40, 38 + 33]);
    expect(on('2025-05-14')).toEqual([0, 0]);
  });

  it('goes on from the last day recorded when what stakers did stops before the day', () => {
    const until = (day: string): Tables => ({
      ...tables,
      movement: tables.movement.filter(m => (m.day_start_date ?? '') <= day),
    });
    expect(inputOn('2026-12-23', until('2026-12-20'))).toMatchObject({ deposited: { expected: 100, lastMonth: 100 } });
    expect(inputOn('2026-12-23', until('2026-12-20'))?.mergeHistory).toHaveLength(40);
    expect(inputOn('2026-12-23', until('2025-05-01'))).toBeNull();
  });
});

describe('sized', () => {
  it('lets runs stray as far as past forecasts did, or not at all when too few were over', () => {
    const strays = (day: string): SimulationInput['strays'] | null => {
      const input = inputOn(day, tables);
      return input && sized(input).strays;
    };
    expect(strays('2025-06-11')).toEqual({ deposits: 0, exits: 0, merging: 1 });
    expect(strays('2026-12-23')?.merging).toBeGreaterThan(1);
  });
});
