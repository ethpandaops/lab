import { describe, expect, it } from 'vitest';

import type { EntityCredentials } from '@/pages/ethereum/validators/hooks/useEntityCredentials';

import { entitiesToReach, fullyCompounding, remainingStake } from './remaining';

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
  entity('mid', 150, 0),
  entity('small', 30, 50, { stakeEth: 80, compoundingEth: 50 }),
  entity('done', 0, 70, { stakeEth: 70, compoundingEth: 0 }),
  entity('exiting', 20, 0, { stakeEth: 60, compoundingEth: 0 }),
  entity('depositing', 10, 40, { stakeEth: 10, compoundingEth: 0 }),
  entity('compounding', 5, 202, { stakeEth: 225, compoundingEth: 200 }),
  entity('slow', 100_000, 340, { stakeEth: 100_300, compoundingEth: 0 }),
];
const TOTAL = entities.reduce((sum, e) => sum + e.stakeEth, 0);
const COMPOUNDING = entities.reduce((sum, e) => sum + e.byType['0x02'].stakeEth, 0);
const REWARD_RATE = 0.01;
const { rows, aggregateEth } = remainingStake(entities, COMPOUNDING, TOTAL, AGGREGATES, FROM, TO, REWARD_RATE);
const row = (name: string): (typeof rows)[number] | undefined => rows.find(r => r.entity === name);

describe('remainingStake', () => {
  it('lists named entities by the stake they still have to move', () => {
    expect(rows.map(r => r.entity)).toEqual([
      'slow',
      'mid',
      'big',
      'small',
      'exiting',
      'depositing',
      'compounding',
      'done',
    ]);
    expect(rows.map(r => r.remainingEth)).toEqual([100_000, 150, 100, 30, 20, 10, 5, 0]);
  });

  it("adds each entity's stake to the share left by those before it", () => {
    [100_000, 100_150, 100_250, 100_280, 100_300, 100_310, 100_315, 100_315].forEach((moved, i) =>
      expect(rows[i]?.shareIfMoved).toBeCloseTo((COMPOUNDING + moved) / TOTAL)
    );
  });

  it('sums the aggregate buckets apart', () => {
    expect(aggregateEth).toBe(250);
  });

  it('counts stake that left 0x01 and arrived on 0x02 beyond its rewards, and when the rest follows', () => {
    const moved = 300 - 200 * (1 + REWARD_RATE);
    expect(row('big')?.movedEth).toBeCloseTo(moved);
    expect(row('big')?.status).toBe('moving');
    expect(((row('big')?.doneBy ?? 0) - TO) / DAY).toBeCloseTo((100 / moved) * 30);
  });

  it('holds an entity that would take more than ten years at its pace as stalled, with no finish', () => {
    expect(row('slow')?.movedEth).toBe(300);
    expect(row('slow')?.status).toBe('stalled');
    expect(row('slow')?.doneBy).toBeNull();
  });

  it('counts 0x02 stake that grew by no more than its rewards as not moving, even as 0x01 stake exits', () => {
    expect(row('compounding')?.movedEth).toBe(0);
    expect(row('compounding')?.status).toBe('stalled');
  });

  it('counts neither exits nor new 0x02 deposits as moving', () => {
    expect(row('exiting')?.movedEth).toBe(0);
    expect(row('exiting')?.status).toBe('stalled');
    expect(row('exiting')?.doneBy).toBeNull();
    expect(row('depositing')?.movedEth).toBe(0);
    expect(row('depositing')?.status).toBe('stalled');
  });

  it('holds an entity that gained stake off 0x02, or held it, as stalled', () => {
    expect(row('mid')?.movedEth).toBe(0);
    expect(row('mid')?.status).toBe('stalled');
    expect(row('small')?.status).toBe('stalled');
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
    expect(entitiesToReach(rows, (COMPOUNDING + 100_316) / TOTAL)).toBeNull();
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
