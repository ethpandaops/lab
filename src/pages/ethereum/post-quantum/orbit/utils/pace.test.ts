import { describe, expect, it } from 'vitest';

import { THRESHOLDS } from '@/pages/ethereum/post-quantum/orbit/constants';

import type { CoreDay, CoreEntity } from './core';
import { projectCore, seatPaces, soloPassing } from './pace';

const entity = (name: string, seats: number, meanEth: number, entityEth = seats * meanEth): CoreEntity => ({
  entity: name,
  seats,
  coreEth: seats * meanEth,
  total: { eth: entityEth, validators: seats },
});
const day = (date: string, entities: CoreEntity[]): CoreDay => ({
  day: date,
  epoch: 0,
  coreEth: entities.reduce((s, e) => s + e.coreEth, 0),
  networkEth: 0,
  minEth: 0,
  entities,
});

describe('seatPaces', () => {
  it('measures each entity from the first day of the range, counting one that was absent from zero', () => {
    const days = [
      day('2026-11-10', [entity('a', 10, 2048)]),
      day('2026-11-20', [entity('a', 40, 2048)]),
      day('2026-12-14', [entity('a', 30, 2048), entity('b', 12, 2048)]),
    ];
    expect(seatPaces(days)).toEqual([
      { entity: 'a', perDay: 20 / 34 },
      { entity: 'b', perDay: 12 / 34 },
    ]);
  });

  it('measures over the last window of days when given one', () => {
    const days = [
      day('2026-11-10', [entity('a', 10, 2048)]),
      day('2026-11-20', [entity('a', 40, 2048)]),
      day('2026-12-14', [entity('a', 30, 2048), entity('b', 12, 2048)]),
    ];
    expect(seatPaces(days, 30)).toEqual([
      { entity: 'a', perDay: -10 / 24 },
      { entity: 'b', perDay: 12 / 24 },
    ]);
  });
});

describe('projectCore', () => {
  it('keeps the core full, caps growth at what the stake fills at 2,048 ETH, and pushes out the smallest validators', () => {
    const start = [entity('grower', 40, 2048, 50 * 2048), entity('small', 30, 1500), entity('large', 30, 2000)];
    const paces = [
      { entity: 'grower', perDay: 2 },
      { entity: 'small', perDay: 0 },
      { entity: 'large', perDay: 0 },
    ];
    const at = projectCore(start, paces, 100, 20);
    expect(at.entities.map(e => [e.entity, e.seats])).toEqual([
      ['grower', 50],
      ['large', 30],
      ['small', 20],
    ]);
    expect(at.coreEth).toBe(50 * 2048 + 30 * 2000 + 20 * 1500);
  });

  it("gives seats a capped grower can't take back to the entities that were losing them", () => {
    const start = [entity('grower', 40, 2048, 45 * 2048), entity('loser', 60, 1900)];
    const paces = [
      { entity: 'grower', perDay: 1 },
      { entity: 'loser', perDay: -1 },
    ];
    expect(projectCore(start, paces, 100, 30).entities.map(e => [e.entity, e.seats])).toEqual([
      ['loser', 55],
      ['grower', 45],
    ]);
  });

  it("pushes out the smallest of today's validators, never a grower's new 2,048 ETH ones", () => {
    const start = [entity('grower', 10, 1000, 1e9), entity('other', 90, 1500)];
    const paces = [{ entity: 'grower', perDay: 1 }];
    const at = projectCore(start, paces, 100, 30);
    expect(at.entities.map(e => [e.entity, e.seats, e.coreEth])).toEqual([
      ['other', 70, 70 * 1500],
      ['grower', 30, 30 * 2048],
    ]);
  });
});

describe('soloPassing', () => {
  const [, half] = THRESHOLDS;
  const others = (seats: number): CoreEntity[] => ['b', 'c', 'd', 'e'].map(name => entity(name, seats, 2048));
  const start = day('2026-12-10', others(25));
  const today = day('2026-12-20', [entity('a', 20, 2048, 1e9), ...others(20)]);

  it('steps through the holders it takes until the first day one holder alone passes half', () => {
    expect(soloPassing(start, today, 100, half, 365)).toEqual({
      day: 16,
      entity: 'a',
      steps: [
        { day: 7, holders: 2 },
        { day: 16, holders: 1 },
      ],
    });
  });

  it('finds nothing past the horizon, or when one holder already passes half', () => {
    expect(soloPassing(start, today, 100, half, 15)).toBeNull();
    const alone = day('2026-12-20', [entity('a', 60, 2048, 1e9), ...others(10)]);
    expect(soloPassing(start, alone, 100, half, 365)).toBeNull();
  });
});
