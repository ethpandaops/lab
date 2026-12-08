import type { ConsolidationDay } from '@/pages/ethereum/validators/hooks/useConsolidationHistory';
import type { CredentialDay } from '@/pages/ethereum/validators/hooks/useCredentialHistory';
import { dailyConsolidationChurnEth } from '@/pages/ethereum/validators/consolidations/utils/consolidations';

const WEEK = 7;

interface CapacityDay {
  day: string;
  /** Source balance queued that day as a share of the day's consolidation churn limit */
  used: number;
  /** The same over the seven days ending that day; null until the range holds seven days */
  usedWeek: number | null;
  waitEpochsP50: number | null;
  waitEpochsMax: number | null;
}

export interface Capacity {
  days: CapacityDay[];
  /** Source balance queued over the range as a share of the range's churn limit; null when no day has a limit */
  used: number | null;
  /** Days that queued more than their own churn limit */
  daysOver: number;
  longestWait: { day: string; epochs: number } | null;
}

/**
 * How much of the consolidation churn each day of the range used, against the limit the day's total stake set under
 * the fork in force, and how long consolidations waited for it. Days without a stake snapshot are left out.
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

  let longestWait: Capacity['longestWait'] = null;
  const days = rows.map((d, i) => {
    if (d.waitEpochsMax !== null && d.waitEpochsMax > (longestWait?.epochs ?? -1)) {
      longestWait = { day: d.day, epochs: d.waitEpochsMax };
    }
    const week = i + 1 >= WEEK ? rows.slice(i + 1 - WEEK, i + 1) : null;
    return {
      day: d.day,
      used: d.queuedEth / d.limit,
      usedWeek: week ? week.reduce((sum, w) => sum + w.queuedEth, 0) / week.reduce((sum, w) => sum + w.limit, 0) : null,
      waitEpochsP50: d.waitEpochsP50,
      waitEpochsMax: d.waitEpochsMax,
    };
  });

  const limit = rows.reduce((sum, d) => sum + d.limit, 0);
  return {
    days,
    used: limit ? rows.reduce((sum, d) => sum + d.queuedEth, 0) / limit : null,
    daysOver: days.filter(d => d.used > 1).length,
    longestWait,
  };
}
