import { describe, expect, it } from 'vitest';

import type { ConsolidationDay } from '@/pages/ethereum/validators/hooks/useConsolidationHistory';
import type { EntityMoveDay } from '@/pages/ethereum/validators/hooks/useConsolidationsByEntity';
import type { CredentialDay } from '@/pages/ethereum/validators/hooks/useCredentialHistory';

import { churnCapacity, limitFullSince, raisedChurnEpoch } from './capacity';

const TOTAL = 65_536_000;
const ELECTRA_LIMIT = (TOTAL / 65_536 - 256) * 225;
const GLOAS_LIMIT = (TOTAL / 65_536) * 225;
const EPOCHS_TO_WITHDRAW = 256;

const day = (i: number): string => `2026-09-${String(i + 1).padStart(2, '0')}`;
const lastEpoch = (i: number): number => 10_224 + i * 225;
/** The fork lands at the start of day 10 */
const GLOAS_EPOCH = lastEpoch(9) + 1;

const snapshot = (i: number): CredentialDay => ({
  day: day(i),
  epoch: lastEpoch(i),
  byType: { '0x00': { count: 0, stakeEth: 0 }, '0x01': { count: 0, stakeEth: 0 }, '0x02': { count: 0, stakeEth: 0 } },
  activeCount: 0,
  totalStakeEth: TOTAL,
});

const consolidation = (
  i: number,
  queuedEth: number,
  processedEth: number,
  waitEpochs: number | null
): ConsolidationDay => ({
  day: day(i),
  epoch: lastEpoch(i),
  queued: 0,
  queuedEth,
  processed: 0,
  processedEth,
  waitEpochsP50: waitEpochs,
  waitEpochsMax: waitEpochs,
  pending: null,
  pendingEth: null,
  switches: null,
});

const credentials = Array.from({ length: 20 }, (_, i) => snapshot(i));

describe('churnCapacity', () => {
  const consolidations = [
    consolidation(0, 0.5 * ELECTRA_LIMIT, 0.5 * ELECTRA_LIMIT, 7),
    consolidation(1, 3 * ELECTRA_LIMIT, ELECTRA_LIMIT, 300),
    consolidation(2, 0, ELECTRA_LIMIT, null),
    consolidation(15, ELECTRA_LIMIT, 0.25 * GLOAS_LIMIT, 5),
  ];
  const moves: EntityMoveDay[] = [
    { day: day(0), entity: 'a', consolidatedEth: 0.3 * ELECTRA_LIMIT, switchedEth: 640, mergedEth: 0 },
    { day: day(0), entity: 'b', consolidatedEth: 0, switchedEth: 0, mergedEth: 0.2 * ELECTRA_LIMIT },
    { day: day(1), entity: 'a', consolidatedEth: ELECTRA_LIMIT, switchedEth: 0, mergedEth: 0 },
    { day: day(5), entity: 'a', consolidatedEth: 999, switchedEth: 0, mergedEth: 0 },
    { day: day(15), entity: 'a', consolidatedEth: 0.25 * GLOAS_LIMIT, switchedEth: 0, mergedEth: 0 },
  ];
  const days = churnCapacity(consolidations, credentials, moves, GLOAS_EPOCH);

  it("measures each day's bookings and moves against its own fork's limit", () => {
    expect(days.map(d => d.booked)).toEqual([0.5, 3, 0, ELECTRA_LIMIT / GLOAS_LIMIT]);
    expect(days.map(d => d.moved)).toEqual([0.5, 1, 1, 0.25]);
  });

  it('splits what moved into stake reaching 0x02 and merges, leaving out switches, which use no churn', () => {
    expect(days.map(d => d.onto)).toEqual([0.3, 1, null, 0.25]);
    expect(days.map(d => d.merged)).toEqual([0.2, 0, null, 0]);
  });

  it('splits a day that moved nothing without waiting for its split', () => {
    const [quiet] = churnCapacity([consolidation(4, 0, 0, null)], credentials, [], GLOAS_EPOCH);
    expect([quiet?.onto, quiet?.merged]).toEqual([0, 0]);
  });

  it('skips days without a stake snapshot', () => {
    expect(churnCapacity([consolidation(25, 1, 1, 7)], credentials, [], GLOAS_EPOCH)).toEqual([]);
  });

  it('holds a queue from before Gloas to the Electra limit until it clears', () => {
    const queued = Array.from({ length: 20 }, (_, i) =>
      consolidation(i, ELECTRA_LIMIT, i < 14 ? ELECTRA_LIMIT : GLOAS_LIMIT, i < 10 ? 2 * 225 : 5)
    );
    expect(churnCapacity(queued, credentials, [], GLOAS_EPOCH).every(d => d.moved >= 1)).toBe(true);
  });
});

describe('raisedChurnEpoch', () => {
  it('waits for the last exit given before the fork, and for its balance to move', () => {
    const days = [consolidation(8, 1, 1, 900), consolidation(9, 1, 1, 400), consolidation(10, 1, 1, 5)];
    const midDay = lastEpoch(9) - 100;
    expect(raisedChurnEpoch(days, midDay)).toBe(lastEpoch(8) + 900 + EPOCHS_TO_WITHDRAW);
  });

  it('keeps the queue as long as it is now until a fork still to come', () => {
    expect(raisedChurnEpoch([consolidation(3, 1, 1, 900), consolidation(4, 0, 1, null)], GLOAS_EPOCH)).toBe(
      GLOAS_EPOCH + (900 - 225) + EPOCHS_TO_WITHDRAW
    );
  });

  it('only waits for balances to move when nothing is queued', () => {
    expect(raisedChurnEpoch([], GLOAS_EPOCH)).toBe(GLOAS_EPOCH + EPOCHS_TO_WITHDRAW);
  });
});

describe('limitFullSince', () => {
  const since = (...used: number[]): string | null =>
    limitFullSince(
      churnCapacity(
        used.map((share, i) => consolidation(i, 0, share * ELECTRA_LIMIT, null)),
        credentials,
        [],
        null
      )
    );

  it('starts at the first of the full days that reach the latest', () => {
    expect(since(1, 0.88, 0.975, 1.016, 0.99)).toBe(day(2));
    expect(since(0.99, 1)).toBe(day(0));
  });

  it('is null once the latest day leaves churn unused, however long the limit was full before', () => {
    expect(since(1, 1, 1, 0.94)).toBeNull();
    expect(since(1, 0)).toBeNull();
    expect(since()).toBeNull();
  });
});
