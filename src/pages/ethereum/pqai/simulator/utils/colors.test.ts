import { describe, expect, it } from 'vitest';

import type { CountView } from '@/pages/ethereum/pqai/orbit/constants';
import { entityColors } from '@/pages/ethereum/pqai/orbit/utils/chart';
import type { CoreDay } from '@/pages/ethereum/pqai/orbit/utils/core';

import { chartedHolders } from './colors';
import type { StakeGroup } from './simulation';

/** Sixteen colours that look different */
const palette = [0x00, 0x66, 0xaa, 0xff].flatMap(r =>
  [0x00, 0x77, 0xdd, 0xff].map(g => `#${((r << 16) | (g << 8) | (255 - r)).toString(16).padStart(6, '0')}`)
);
const view: CountView = { by: 'organisation', splitBy: 'operator_organisation', split: [] };
const core: CoreDay = {
  day: '2026-12-21',
  epoch: 1,
  coreEth: 1000,
  networkEth: 5000,
  minEth: 1,
  entities: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((entity, i) => ({
    entity,
    seats: 1,
    coreEth: 100 - i,
    total: null,
  })),
};
const group = (organisation: string, eth: number): StakeGroup => ({
  seed: 1,
  organisation,
  operatorOrganisation: organisation,
  operator: organisation,
  oneAddress: true,
  smallCount: 1,
  smallEth: eth,
  largeEth: [],
  arrivingEth: 0,
});

describe('chartedHolders', () => {
  it("gives the core's largest their Orbit colours, then the ones with most stake one of their own", () => {
    const outside = ['p', 'q', 'r', 's', 't'].map((id, i) => group(id, 500 - i));
    const groups = [group('unknown', 9000), group('a', 10), group('g', 498.5), ...outside];
    const input = { groups, paces: [], depositedPerDay: 0, exitedPerDay: 0 };
    const { ids, colors } = chartedHolders(core, input, view, palette);

    expect(ids).toEqual(['a', 'b', 'c', 'd', 'e', 'f', 'p', 'q', 'g', 'r']);
    const orbit = entityColors([core], palette);
    expect(colors.slice(0, 6)).toEqual(ids.slice(0, 6).map(id => orbit.get(id)));
    expect(new Set(colors).size).toBe(ids.length);
  });
});
