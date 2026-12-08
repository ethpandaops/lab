import { describe, expect, it } from 'vitest';

import type { EntityCredentials } from '@/pages/ethereum/validators/hooks/useEntityCredentials';

import { entitiesToReach, remainingStake } from './remaining';

function entity(
  name: string,
  onePoint: number,
  compounding: number,
  startShare: number | null = null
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
    startCompoundingShare: startShare,
  };
}

const AGGREGATES = new Set(['solo_stakers', 'unknown']);

const entities = [
  entity('big', 100, 300, 0.5),
  entity('solo_stakers', 250, 50),
  entity('mid', 150, 0),
  entity('small', 30, 50),
  entity('done', 0, 70),
];
const TOTAL = entities.reduce((sum, e) => sum + e.stakeEth, 0);
const COMPOUNDING = entities.reduce((sum, e) => sum + e.byType['0x02'].stakeEth, 0);

describe('remainingStake', () => {
  const { rows, aggregateEth } = remainingStake(entities, COMPOUNDING, TOTAL, AGGREGATES);

  it('lists named entities by the stake they still have to move', () => {
    expect(rows.map(r => r.entity)).toEqual(['mid', 'big', 'small']);
    expect(rows.map(r => r.remainingEth)).toEqual([150, 100, 30]);
  });

  it("adds each entity's stake to the share left by those before it", () => {
    const shares = rows.map(r => r.shareIfMoved);
    [COMPOUNDING + 150, COMPOUNDING + 250, COMPOUNDING + 280].forEach((eth, i) =>
      expect(shares[i]).toBeCloseTo(eth / TOTAL)
    );
  });

  it('sums the aggregate buckets apart', () => {
    expect(aggregateEth).toBe(250);
  });

  it("measures each entity's change in compounding share", () => {
    expect(rows.find(r => r.entity === 'big')?.change).toBeCloseTo(0.25);
    expect(rows.find(r => r.entity === 'mid')?.change).toBeNull();
  });
});

describe('entitiesToReach', () => {
  const { rows } = remainingStake(entities, COMPOUNDING, TOTAL, AGGREGATES);

  it('counts the entities, in order, it takes to reach a share', () => {
    expect(entitiesToReach(rows, (COMPOUNDING + 150) / TOTAL)).toBe(1);
    expect(entitiesToReach(rows, (COMPOUNDING + 200) / TOTAL)).toBe(2);
  });

  it('is null when every listed entity together falls short', () => {
    expect(entitiesToReach(rows, (COMPOUNDING + 281) / TOTAL)).toBeNull();
  });
});
