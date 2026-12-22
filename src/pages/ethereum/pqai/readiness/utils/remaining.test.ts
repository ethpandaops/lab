import { describe, expect, it } from 'vitest';

import type { EntityMoveDay } from '@/pages/ethereum/validators/hooks/useConsolidationsByEntity';
import type { EntityCredentials } from '@/pages/ethereum/validators/hooks/useEntityCredentials';

import { entityRows, movedByEntity } from './remaining';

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
  entity('big', 100, 300, { stakeEth: 400, compoundingEth: 200 }),
  entity('solo_stakers', 250, 50),
  entity('mid', 150, 0, { stakeEth: 150, compoundingEth: 0 }),
  entity('small', 30, 50, { stakeEth: 80, compoundingEth: 50 }),
  entity('elsewhere', 64, 0, { stakeEth: 704, compoundingEth: 0 }),
  entity('slow', 100_000, 340, { stakeEth: 100_340, compoundingEth: 0 }),
  entity('switched', 0, 640, { stakeEth: 640, compoundingEth: 0 }),
  entity('born', 0, 2_048),
  entity('nearly', 32, 4_000, { stakeEth: 4_032, compoundingEth: 0 }),
  entity('topped-up', 0, 96, { stakeEth: 64, compoundingEth: 40 }),
];
const MOVED = new Map([
  ['big', 50],
  ['small', 31],
  ['elsewhere', 640],
  ['slow', 300],
  ['solo_stakers', 1_000],
]);
const { rows, aggregateEth } = entityRows(entities, MOVED, AGGREGATES, FROM, TO);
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
});

describe('entityRows', () => {
  it('ranks every entity by stake, finished or not', () => {
    expect(rows.map(r => r.entity)).toEqual([
      'slow',
      'nearly',
      'born',
      'switched',
      'big',
      'mid',
      'topped-up',
      'small',
      'elsewhere',
    ]);
  });

  it('counts the validators still on 0x00 and 0x01', () => {
    const [split] = entityRows(
      [
        {
          ...entity('mixed', 64, 2_048),
          byType: {
            '0x00': { count: 7, stakeEth: 224 },
            '0x01': { count: 2, stakeEth: 64 },
            '0x02': { count: 1, stakeEth: 2_048 },
          },
        },
      ],
      new Map(),
      AGGREGATES,
      FROM,
      TO
    ).rows;
    expect(split?.validators).toEqual({ '0x00': 7, '0x01': 2 });
  });

  it('sums the aggregate buckets apart', () => {
    expect(aggregateEth).toBe(250);
  });

  it('carries what an entity moved on to when the rest follows', () => {
    expect(row('big')?.status).toBe('moving');
    expect(((row('big')?.doneBy ?? 0) - TO) / DAY).toBeCloseTo((100 / 50) * 30);
  });

  it('counts stake moved into validators labelled otherwise, though its own share on 0x02 stays put', () => {
    expect(row('elsewhere')?.compoundingShare).toBe(0);
    expect(row('elsewhere')?.status).toBe('moving');
    expect(((row('elsewhere')?.doneBy ?? 0) - TO) / DAY).toBeCloseTo((64 / 640) * 30);
  });

  it('holds an entity that moved less than one validator, nothing, or too slowly to finish in ten years as stalled', () => {
    expect([row('small'), row('mid'), row('slow')].map(r => [r?.status, r?.doneBy])).toEqual([
      ['stalled', null],
      ['stalled', null],
      ['stalled', null],
    ]);
  });

  it('tells entities that cut over to 0x02 since Electra from those with nothing to move then', () => {
    expect(['nearly', 'switched', 'born', 'topped-up'].map(name => [name, row(name)?.status])).toEqual([
      ['nearly', 'cut-over'],
      ['switched', 'cut-over'],
      ['born', 'started'],
      ['topped-up', 'started'],
    ]);
    expect(row('nearly')?.doneBy).toBeNull();
  });
});
