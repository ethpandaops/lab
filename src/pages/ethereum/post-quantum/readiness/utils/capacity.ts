import type { ConsolidationDay } from '@/pages/ethereum/validators/hooks/useConsolidationHistory';
import type { EntityMoveDay } from '@/pages/ethereum/validators/hooks/useConsolidationsByEntity';
import type { CredentialDay } from '@/pages/ethereum/validators/hooks/useCredentialHistory';
import { dailyConsolidationChurnEth } from '@/pages/ethereum/validators/consolidations/utils/consolidations';
import { EPOCHS_PER_DAY } from '@/utils/churn';

interface CapacityDay {
  day: string;
  /**
   * Source balance that joined the queue that day as a share of the day's consolidation churn limit. Past 1, the rest
   * was given later days' churn.
   */
  booked: number;
  /**
   * Balance the queue moved that day as a share of the limit, which the churn holds to 1: the part 0x01 validators
   * moved onto 0x02, and the part that merged 0x02 validators, whose stake was already on it. Null until the day's
   * split is recorded.
   */
  onto: number | null;
  merged: number | null;
  /** Median days the day's consolidations waited for churn; null when none joined */
  waitDays: number | null;
}

export interface Capacity {
  days: CapacityDay[];
  /** ETH the churn allowed over the range */
  limitEth: number;
  /** ETH the queue moved onto targets over the range */
  movedEth: number;
  /** ETH of `movedEth` that 0x01 validators moved onto 0x02, and that merged 0x02 validators, over the split days */
  ontoEth: number;
  mergedEth: number;
  /** Days whose consolidations waited more than a day for churn, at the median */
  backedUpDays: number;
}

/**
 * How much of the consolidation churn each day of the range booked and moved, against the limit the day's total stake
 * set under the fork in force, how much of what moved reached 0x02 rather than merging stake already on it, and how
 * long consolidations waited for churn. Days without a stake snapshot are left out.
 */
export function churnCapacity(
  consolidations: ConsolidationDay[],
  credentials: CredentialDay[],
  moves: EntityMoveDay[],
  gloasEpoch: number | null
): Capacity {
  const snapshots = new Map(credentials.map(d => [d.day, d]));
  const split = new Map<string, { ontoEth: number; mergedEth: number }>();
  for (const m of moves) {
    const day = split.get(m.day) ?? { ontoEth: 0, mergedEth: 0 };
    day.ontoEth += m.consolidatedEth;
    day.mergedEth += m.mergedEth;
    split.set(m.day, day);
  }
  const rows = consolidations.flatMap(d => {
    const snapshot = snapshots.get(d.day);
    if (!snapshot) return [];
    const limit = dailyConsolidationChurnEth(snapshot.totalStakeEth, snapshot.epoch, gloasEpoch);
    const parts = split.get(d.day) ?? (d.processedEth === 0 ? { ontoEth: 0, mergedEth: 0 } : null);
    return limit > 0 ? [{ ...d, limit, parts }] : [];
  });

  const days = rows.map(d => ({
    day: d.day,
    booked: d.queuedEth / d.limit,
    onto: d.parts && d.parts.ontoEth / d.limit,
    merged: d.parts && d.parts.mergedEth / d.limit,
    waitDays: d.waitEpochsP50 === null ? null : d.waitEpochsP50 / EPOCHS_PER_DAY,
  }));

  return {
    days,
    limitEth: rows.reduce((sum, d) => sum + d.limit, 0),
    movedEth: rows.reduce((sum, d) => sum + d.processedEth, 0),
    ontoEth: rows.reduce((sum, d) => sum + (d.parts?.ontoEth ?? 0), 0),
    mergedEth: rows.reduce((sum, d) => sum + (d.parts?.mergedEth ?? 0), 0),
    backedUpDays: days.filter(d => (d.waitDays ?? 0) > 1).length,
  };
}
