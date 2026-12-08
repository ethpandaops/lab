import { describe, expect, it } from 'vitest';

import { entityGroupOf } from '@/pages/ethereum/clients/utils/client-share';
import type { EntityMoveDay } from '@/pages/ethereum/validators/hooks/useConsolidationsByEntity';
import type { EntityCredentials } from '@/pages/ethereum/validators/hooks/useEntityCredentials';

import { entitiesToReach, fullyCompounding, movedByEntity, remainingStake } from './remaining';

const DAY = 86_400;
const TO = 1_800_000_000;
const FROM = TO - 30 * DAY;

function entity(
  name: string,
  onePoint: number,
  compounding: number,
  start: EntityCredentials['start'] = null
): EntityCredentials {
  return {
    entity: name,
    byType: {
      '0x00': { count: 0, stakeEth: 0 },
      '0x01': { count: onePoint / 32, stakeEth: onePoint },
      '0x02': { count: 1, stakeEth: compounding },
    },
    validators: onePoint / 32 + 1,
    stakeEth: onePoint + compounding,
    start,
  };
}

const AGGREGATES = new Set(['solo_stakers', 'unknown']);

const entities = [
  entity('big', 100, 300),
  entity('solo_stakers', 250, 50),
  entity('mid', 150, 0),
  entity('small', 30, 50),
  entity('done', 0, 70),
  entity('elsewhere', 64, 0),
  entity('slow', 100_000, 340),
];
const MOVED = new Map([
  ['big', 50],
  ['small', 31],
  ['elsewhere', 640],
  ['slow', 300],
  ['solo_stakers', 1_000],
]);
const TOTAL = entities.reduce((sum, e) => sum + e.stakeEth, 0);
const COMPOUNDING = entities.reduce((sum, e) => sum + e.byType['0x02'].stakeEth, 0);
const { rows, aggregateEth } = remainingStake(entities, MOVED, COMPOUNDING, TOTAL, AGGREGATES, FROM, TO);
const row = (name: string): (typeof rows)[number] | undefined => rows.find(r => r.entity === name);

const move = (day: string, entity: string, consolidatedEth: number, switchedEth = 0, mergedEth = 0): EntityMoveDay => ({
  day,
  entity,
  consolidatedEth,
  switchedEth,
  mergedEth,
});

describe('movedByEntity', () => {
  const moves = [
    move('2026-09-01', 'kiln_lido', 1_000),
    move('2026-09-02', 'kiln_lido', 64, 32),
    move('2026-09-02', 'lido', 0, 0, 2_048),
    move('2026-09-15', 'figment', 96),
    move('2026-09-30', 'figment', 32, 0, 500),
    move('2026-10-01', 'figment', 1_000),
  ];

  it('sums consolidations and switches after the first snapshot through the last, leaving merges out', () => {
    expect(movedByEntity(moves, '2026-09-01', '2026-09-30')).toEqual(
      new Map([
        ['kiln_lido', 96],
        ['lido', 0],
        ['figment', 128],
      ])
    );
  });

  it("sums a group's members under the group", () => {
    expect(movedByEntity(moves, '2026-09-01', '2026-09-30', e => entityGroupOf(e) ?? e)).toEqual(
      new Map([
        ['*lido', 96],
        ['figment', 128],
      ])
    );
  });
});

describe('remainingStake', () => {
  it('lists named entities by the stake they still have to move', () => {
    expect(rows.map(r => r.entity)).toEqual(['slow', 'mid', 'big', 'elsewhere', 'small', 'done']);
    expect(rows.map(r => r.remainingEth)).toEqual([100_000, 150, 100, 64, 30, 0]);
  });

  it("adds each entity's stake to the share left by those before it", () => {
    [100_000, 100_150, 100_250, 100_314, 100_344, 100_344].forEach((moved, i) =>
      expect(rows[i]?.shareIfMoved).toBeCloseTo((COMPOUNDING + moved) / TOTAL)
    );
  });

  it('sums the aggregate buckets apart', () => {
    expect(aggregateEth).toBe(250);
  });

  it('carries what an entity moved on to when the rest follows', () => {
    expect(row('big')?.movedEth).toBe(50);
    expect(row('big')?.status).toBe('moving');
    expect(((row('big')?.doneBy ?? 0) - TO) / DAY).toBeCloseTo((100 / 50) * 30);
  });

  it('counts stake moved into validators labelled otherwise, though its own share on 0x02 stays put', () => {
    expect(row('elsewhere')?.compoundingShare).toBe(0);
    expect(row('elsewhere')?.status).toBe('moving');
    expect(((row('elsewhere')?.doneBy ?? 0) - TO) / DAY).toBeCloseTo((64 / 640) * 30);
  });

  it('holds an entity that moved less than one validator, or nothing, as stalled', () => {
    expect(row('small')?.status).toBe('stalled');
    expect(row('small')?.doneBy).toBeNull();
    expect(row('mid')?.movedEth).toBe(0);
    expect(row('mid')?.status).toBe('stalled');
  });

  it('holds an entity that would take more than ten years at its pace as stalled, with no finish', () => {
    expect(row('slow')?.movedEth).toBe(300);
    expect(row('slow')?.status).toBe('stalled');
    expect(row('slow')?.doneBy).toBeNull();
  });

  it('marks an entity with everything on 0x02 as done', () => {
    expect(row('done')?.status).toBe('done');
    expect(row('done')?.doneBy).toBeNull();
  });
});

describe('entitiesToReach', () => {
  it('counts the entities, in order, it takes to reach a share', () => {
    expect(entitiesToReach(rows, (COMPOUNDING + 100_000) / TOTAL)).toBe(1);
    expect(entitiesToReach(rows, (COMPOUNDING + 100_200) / TOTAL)).toBe(3);
  });

  it('is null when every listed entity together falls short', () => {
    expect(entitiesToReach(rows, (COMPOUNDING + 100_345) / TOTAL)).toBeNull();
  });
});

describe('fullyCompounding', () => {
  const rows = fullyCompounding(
    [
      entity('switched', 0, 640, { stakeEth: 640, compoundingEth: 0 }),
      entity('born', 0, 2_048),
      entity('nearly', 32, 4_000, { stakeEth: 4_032, compoundingEth: 0 }),
      entity('halfway', 320, 320, { stakeEth: 640, compoundingEth: 0 }),
      entity('solo_stakers', 0, 5_000, { stakeEth: 5_000, compoundingEth: 0 }),
    ],
    AGGREGATES
  );

  it('lists named entities with at least 99% on 0x02, largest first', () => {
    expect(rows.map(r => r.entity)).toEqual(['nearly', 'born', 'switched']);
  });

  it('tells entities that cut over from those that started on 0x02', () => {
    expect(rows.map(r => [r.entity, r.cutOver, r.offAtElectraEth])).toEqual([
      ['nearly', true, 4_032],
      ['born', false, 0],
      ['switched', true, 640],
    ]);
  });
});
