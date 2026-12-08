import { describe, expect, it } from 'vitest';

import type { ConsolidationDay } from '@/pages/ethereum/validators/hooks/useConsolidationHistory';
import type { CredentialDay } from '@/pages/ethereum/validators/hooks/useCredentialHistory';

import { churnCapacity } from './capacity';

const TOTAL = 65_536_000;
const ELECTRA_LIMIT = (TOTAL / 65_536 - 256) * 225;
const GLOAS_LIMIT = (TOTAL / 65_536) * 225;
const GLOAS_EPOCH = 1_000;

const day = (i: number): string => `2026-09-${String(i + 1).padStart(2, '0')}`;

const snapshot = (i: number): CredentialDay => ({
  day: day(i),
  epoch: 990 + i,
  byType: { '0x00': { count: 0, stakeEth: 0 }, '0x01': { count: 0, stakeEth: 0 }, '0x02': { count: 0, stakeEth: 0 } },
  activeCount: 0,
  totalStakeEth: TOTAL,
});

const consolidation = (
  i: number,
  queuedEth: number,
  processedEth: number,
  waitEpochsP50: number | null
): ConsolidationDay => ({
  day: day(i),
  queued: 0,
  queuedEth,
  processed: 0,
  processedEth,
  waitEpochsP50,
  waitEpochsMax: waitEpochsP50,
  pending: null,
  pendingEth: null,
  switches: null,
});

describe('churnCapacity', () => {
  const credentials = Array.from({ length: 12 }, (_, i) => snapshot(i));
  const consolidations = [
    consolidation(0, 0.5 * ELECTRA_LIMIT, 0.5 * ELECTRA_LIMIT, 7),
    consolidation(1, 3 * ELECTRA_LIMIT, ELECTRA_LIMIT, 300),
    consolidation(2, 0, ELECTRA_LIMIT, null),
    consolidation(10, ELECTRA_LIMIT, 0.25 * GLOAS_LIMIT, 225),
  ];
  const capacity = churnCapacity(consolidations, credentials, GLOAS_EPOCH);

  it("measures each day's bookings and moves against its own fork's limit", () => {
    expect(capacity.days.map(d => d.booked)).toEqual([0.5, 3, 0, ELECTRA_LIMIT / GLOAS_LIMIT]);
    expect(capacity.days[1]?.moved).toBeCloseTo(1);
    expect(capacity.days[3]?.moved).toBeCloseTo(0.25);
  });

  it('adds up what the churn allowed and what moved over the range', () => {
    expect(capacity.limitEth).toBeCloseTo(3 * ELECTRA_LIMIT + GLOAS_LIMIT);
    expect(capacity.movedEth).toBeCloseTo(2.5 * ELECTRA_LIMIT + 0.25 * GLOAS_LIMIT);
  });

  it('counts the days whose median wait passed a day, but not a day exactly', () => {
    expect(capacity.days.map(d => d.waitDays)).toEqual([7 / 225, 300 / 225, null, 1]);
    expect(capacity.backedUpDays).toBe(1);
  });

  it('skips days without a stake snapshot', () => {
    expect(churnCapacity([consolidation(20, 1, 1, 7)], credentials, GLOAS_EPOCH).days).toEqual([]);
  });
});
