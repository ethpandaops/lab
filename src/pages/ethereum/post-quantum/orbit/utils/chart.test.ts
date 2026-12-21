import { describe, expect, it } from 'vitest';

import { entityColors, extendColors } from './chart';
import type { CoreDay } from './core';

const day = (date: string, entities: Array<[string, number]>): CoreDay => ({
  day: date,
  epoch: 0,
  coreEth: entities.reduce((sum, [, eth]) => sum + eth, 0),
  networkEth: 0,
  minEth: 0,
  entities: entities.map(([entity, coreEth]) => ({ entity, seats: 1, coreEth, total: null })),
});

const BLUE = '#2563eb';
const NEAR_BLUE = '#1d4ed8';
const RED = '#dc2626';
const GREEN = '#16a34a';
const YELLOW = '#eab308';

describe('entityColors', () => {
  const today = [
    day('2026-12-14', [
      ['p2p', 20],
      ['lido', 100],
      ['unknown', 70],
      ['bitmine', 50],
    ]),
  ];

  it('colours each named holder by its size, largest first, with no colour repeated while the palette lasts', () => {
    const colors = entityColors(today, [BLUE, NEAR_BLUE, RED, GREEN, YELLOW]);
    expect(colors.get('lido')).toBe(BLUE);
    expect(new Set([colors.get('lido'), colors.get('bitmine'), colors.get('p2p')]).size).toBe(3);
    expect(colors.has('unknown')).toBe(false);
  });

  it('skips a colour that nearly repeats one already given while a clearly different one is free', () => {
    const colors = entityColors(today, [BLUE, NEAR_BLUE, RED]);
    expect(colors.get('lido')).toBe(BLUE);
    expect(colors.get('bitmine')).toBe(RED);
  });

  it('gives no colour to holders past the palette, so none repeats', () => {
    const colors = entityColors(today, [BLUE, RED]);
    expect([...colors.keys()]).toEqual(['lido', 'bitmine']);
  });

  it("colours a holder new to a bar away from the reserved colours, and keeps everyone else's", () => {
    const colors = extendColors(new Map([['a', BLUE]]), ['a', 'b', 'c'], [BLUE, NEAR_BLUE, RED, GREEN], [RED]);
    expect(colors.get('a')).toBe(BLUE);
    expect(colors.get('b')).toBe(GREEN);
    expect(new Set([colors.get('a'), colors.get('b'), colors.get('c'), RED]).size).toBe(4);
  });
});
