import { consolidationChurnEth, EPOCHS_PER_DAY } from '@/utils/churn';
import { completeBucketEnd } from '@/utils/time';

const DAY = 86_400;
const SECONDS_PER_EPOCH = 384;

/**
 * First epoch of a range of `days` complete UTC days ending yesterday, or Electra's epoch for the whole history.
 * Never earlier than Electra.
 */
export function rangeStartEpoch(
  days: number | null,
  electraEpoch: number,
  genesisTime: number,
  nowMs: number = Date.now()
): number {
  if (days === null) return electraEpoch;
  const startSeconds = completeBucketEnd('day', nowMs) - days * DAY;
  return Math.max(electraEpoch, Math.ceil((startSeconds - genesisTime) / SECONDS_PER_EPOCH));
}

/** ETH consolidations may move in a day at an epoch's total active stake, under the fork in force at that epoch */
export function dailyConsolidationChurnEth(totalStakeEth: number, epoch: number, gloasEpoch: number | null): number {
  const fork = gloasEpoch !== null && epoch >= gloasEpoch ? 'gloas' : 'electra';
  return consolidationChurnEth(totalStakeEth, fork) * EPOCHS_PER_DAY;
}

/** A wait in epochs as minutes, hours or days: "38 min", "5.3 h", "2.1 days" */
export function formatWaitEpochs(epochs: number): string {
  const minutes = (epochs * SECONDS_PER_EPOCH) / 60;
  if (minutes < 60) return `${Math.round(minutes)} min`;
  if (minutes < 48 * 60) return `${(minutes / 60).toFixed(1)} h`;
  return `${(minutes / 1_440).toFixed(1)} days`;
}
