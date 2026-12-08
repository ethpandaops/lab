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

const consolidation = (i: number, queuedEth: number, waitEpochsMax: number | null = null): ConsolidationDay => ({
  day: day(i),
  queued: 0,
  queuedEth,
  processed: 0,
  processedEth: 0,
  waitEpochsP50: waitEpochsMax,
  waitEpochsMax,
  pending: null,
  pendingEth: null,
  switches: null,
});

describe('churnCapacity', () => {
  const credentials = Array.from({ length: 14 }, (_, i) => snapshot(i));
  const queued = [0.5, 0.5, 1.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5].map(share => share * ELECTRA_LIMIT);
  const consolidations = [
    ...queued.map((eth, i) => consolidation(i, eth, i === 2 ? 900 : 10)),
    ...[1, 1, 1, 1].map((share, i) => consolidation(10 + i, share * ELECTRA_LIMIT, 20)),
  ];
  const capacity = churnCapacity(consolidations, credentials, GLOAS_EPOCH);

  it("measures each day against its own fork's limit", () => {
    expect(capacity.days[2]?.used).toBeCloseTo(1.5);
    expect(capacity.days[10]?.used).toBeCloseTo(ELECTRA_LIMIT / GLOAS_LIMIT);
  });

  it('averages the seven days ending each day once there are seven', () => {
    expect(capacity.days[5]?.usedWeek).toBeNull();
    expect(capacity.days[6]?.usedWeek).toBeCloseTo((6 * 0.5 + 1.5) / 7);
  });

  it('sums the range before dividing, so heavier days weigh more', () => {
    const queuedEth = queued.reduce((sum, eth) => sum + eth, 0) + 4 * ELECTRA_LIMIT;
    expect(capacity.used).toBeCloseTo(queuedEth / (10 * ELECTRA_LIMIT + 4 * GLOAS_LIMIT));
  });

  it('counts the days over their limit and finds the longest wait', () => {
    expect(capacity.daysOver).toBe(1);
    expect(capacity.longestWait).toEqual({ day: day(2), epochs: 900 });
  });

  it('skips days without a stake snapshot', () => {
    expect(churnCapacity([consolidation(20, 1)], credentials, GLOAS_EPOCH).days).toEqual([]);
  });
});
