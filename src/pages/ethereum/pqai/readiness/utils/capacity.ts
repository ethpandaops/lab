import type { ConsolidationDay } from '@/pages/ethereum/validators/hooks/useConsolidationHistory';
import type { EntityMoveDay } from '@/pages/ethereum/validators/hooks/useConsolidationsByEntity';
import type { CredentialDay } from '@/pages/ethereum/validators/hooks/useCredentialHistory';
import { dailyConsolidationChurnEth } from '@/pages/ethereum/validators/utils/consolidations';
import { EPOCHS_PER_DAY } from '@/utils/churn';
import { SPEC } from '@/utils/consensus-spec';

/**
 * Share of the limit at which a day counts as full. Balances move in whole validators and the limit is read off the
 * day's closing stake, so a full day measures 97% to 102%.
 */
const FULL_SHARE = 0.95;

export interface CapacityDay {
  day: string;
  /**
   * Source balance that joined the queue that day as a share of the day's consolidation churn limit. Past 1, the rest
   * was given later days' churn.
   */
  booked: number;
  /** Balance the queue moved that day as a share of the limit it was queued under */
  moved: number;
  /**
   * The parts of `moved` that 0x01 validators moved onto 0x02, and that merged 0x02 validators, whose stake was already
   * on it. Null until the day's split is recorded.
   */
  onto: number | null;
  merged: number | null;
  /** Median days the day's consolidations wait for churn; null when none joined */
  waitDays: number | null;
}

const firstEpochOf = (d: ConsolidationDay): number => d.epoch - EPOCHS_PER_DAY + 1;

/**
 * Epoch from which balances move at the Gloas limit. A consolidation keeps the exit epoch it was given on joining the
 * queue, so those queued at the fork first leave at the Electra limit. Until the fork, its queue is taken to be as long
 * as the latest day's.
 */
export function raisedChurnEpoch(consolidations: ConsolidationDay[], gloasEpoch: number): number {
  const queuedBefore = consolidations.filter(d => firstEpochOf(d) < gloasEpoch);
  const lastRead = queuedBefore.at(-1)?.epoch ?? gloasEpoch;
  const lastExit = Math.max(lastRead, ...queuedBefore.map(d => d.epoch + (d.waitEpochsMax ?? 0)));
  return lastExit + Math.max(0, gloasEpoch - lastRead) + SPEC.MIN_VALIDATOR_WITHDRAWABILITY_DELAY;
}

/**
 * How much of the consolidation churn each day with a stake snapshot booked and moved, against the limit the day's total
 * stake set, how much of what moved reached 0x02 rather than merging stake already on it, and how long consolidations
 * wait for churn. `consolidations` go back to before Gloas, whose queue decides when its limit takes hold.
 */
export function churnCapacity(
  consolidations: ConsolidationDay[],
  credentials: CredentialDay[],
  moves: EntityMoveDay[],
  gloasEpoch: number | null
): CapacityDay[] {
  const raisedEpoch = gloasEpoch === null ? null : raisedChurnEpoch(consolidations, gloasEpoch);
  const snapshots = new Map(credentials.map(d => [d.day, d]));
  const split = new Map<string, { ontoEth: number; mergedEth: number }>();
  for (const m of moves) {
    const day = split.get(m.day) ?? { ontoEth: 0, mergedEth: 0 };
    day.ontoEth += m.consolidatedEth;
    day.mergedEth += m.mergedEth;
    split.set(m.day, day);
  }
  return consolidations.flatMap(d => {
    const snapshot = snapshots.get(d.day);
    if (!snapshot) return [];
    const joinLimit = dailyConsolidationChurnEth(snapshot.totalStakeEth, d.epoch, gloasEpoch);
    const moveLimit = dailyConsolidationChurnEth(snapshot.totalStakeEth, firstEpochOf(d), raisedEpoch);
    if (joinLimit <= 0 || moveLimit <= 0) return [];
    const parts = split.get(d.day) ?? (d.processedEth === 0 ? { ontoEth: 0, mergedEth: 0 } : null);
    return [
      {
        day: d.day,
        booked: d.queuedEth / joinLimit,
        moved: d.processedEth / moveLimit,
        onto: parts && parts.ontoEth / moveLimit,
        merged: parts && parts.mergedEth / moveLimit,
        waitDays: d.waitEpochsP50 === null ? null : d.waitEpochsP50 / EPOCHS_PER_DAY,
      },
    ];
  });
}

/** First of the days in a row, up to the latest, that moved the whole limit; null when the latest didn't */
export function limitFullSince(days: CapacityDay[]): string | null {
  const fullDays = [...days].reverse().findIndex(d => d.moved < FULL_SHARE);
  return (fullDays === -1 ? days[0] : days[days.length - fullDays])?.day ?? null;
}
