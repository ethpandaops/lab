import { describe, expect, it } from 'vitest';

import { inputOn, type Measured, type Tables } from './tables';

const stretch = (start: string, merged: number): Measured['stretches'][number] => ({
  start,
  merging: [0, merged],
  paused: [0],
  near: [0],
  untouched: [0],
});
const measured: Measured = {
  through: '2026-12-23',
  stretches: [stretch('2026-09-30', 0.1), stretch('2026-10-14', 0.2), stretch('2026-10-28', 0.3)],
  largeDeposits: [
    { day: '2026-10-28', share: 0.4 },
    { day: '2026-11-11', share: 0.5 },
    { day: '2026-11-25', share: 0.6 },
  ],
  strays: [
    { day: '2026-11-11', deposits: 0.001, exits: 0.002, merging: 5 },
    { day: '2026-11-25', deposits: 0.002, exits: 0.003, merging: 9 },
  ],
};
const nothing: Tables = {
  kinds: { organisation: new Map(), allocator: new Map() },
  addresses: [],
  entities: [],
  queues: [],
  consolidations: [],
  deposits: [],
  exits: [],
};
const on = (day: string): { merged: Array<number | undefined>; share: number; merging: number } => {
  const { mergeHistory, largeDeposits, strays } = inputOn(day, nothing, measured);
  return { merged: mergeHistory.map(s => s.merging[1]), share: largeDeposits, merging: strays.merging };
};

describe('inputOn', () => {
  it('leaves out what stakers did after the day, so an older link never knows what came next', () => {
    expect(on('2026-11-25')).toEqual({ merged: [0.1, 0.2, 0.3], share: 0.6, merging: 9 });
    // The third stretch ends on 25 November
    expect(on('2026-11-24')).toEqual({ merged: [0.1, 0.2], share: 0.5, merging: 5 });
    expect(on('2026-10-28')).toEqual({ merged: [0.1], share: 0.4, merging: 1 });
    expect(on('2026-10-01')).toEqual({ merged: [], share: 0, merging: 1 });
  });
});
