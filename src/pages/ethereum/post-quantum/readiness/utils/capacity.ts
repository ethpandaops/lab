import type { ConsolidationDay } from '@/pages/ethereum/validators/hooks/useConsolidationHistory';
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
  /** Balance the queue moved that day as a share of the limit, which the churn holds to 1 */
  moved: number;
  /** Median days the day's consolidations waited for churn; null when none joined */
  waitDays: number | null;
}

export interface Capacity {
  days: CapacityDay[];
  /** ETH the churn allowed over the range */
  limitEth: number;
  /** ETH the queue moved onto targets over the range */
  movedEth: number;
  /** Days whose consolidations waited more than a day for churn, at the median */
  backedUpDays: number;
}

/**
 * How much of the consolidation churn each day of the range booked and moved, against the limit the day's total stake
 * set under the fork in force, and how long consolidations waited for it. Days without a stake snapshot are left out.
 */
export function churnCapacity(
  consolidations: ConsolidationDay[],
  credentials: CredentialDay[],
  gloasEpoch: number | null
): Capacity {
  const snapshots = new Map(credentials.map(d => [d.day, d]));
  const rows = consolidations.flatMap(d => {
    const snapshot = snapshots.get(d.day);
    if (!snapshot) return [];
    const limit = dailyConsolidationChurnEth(snapshot.totalStakeEth, snapshot.epoch, gloasEpoch);
    return limit > 0 ? [{ ...d, limit }] : [];
  });

  const days = rows.map(d => ({
    day: d.day,
    booked: d.queuedEth / d.limit,
    moved: d.processedEth / d.limit,
    waitDays: d.waitEpochsP50 === null ? null : d.waitEpochsP50 / EPOCHS_PER_DAY,
  }));

  return {
    days,
    limitEth: rows.reduce((sum, d) => sum + d.limit, 0),
    movedEth: rows.reduce((sum, d) => sum + d.processedEth, 0),
    backedUpDays: days.filter(d => (d.waitDays ?? 0) > 1).length,
  };
}
