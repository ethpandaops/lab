import { formatWaitEpochs } from '@/pages/ethereum/validators/utils/consolidations';
import { formatDayLabel } from '@/pages/ethereum/validators/utils/overview';
import { EPOCHS_PER_DAY } from '@/utils/churn';

import type { CapacityDay } from './capacity';
import type { Threshold } from './projection';

/** How far behind full churn the pace may arrive at a threshold and still count as keeping up */
export const BEHIND_TOLERANCE_DAYS = 1;

/** A moment in Unix seconds as "Feb 13, 2027" */
export function formatDate(seconds: number): string {
  return new Date(seconds * 1000).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

/** "4 days", "3 weeks": a span of days, rounded to whole weeks from two weeks up */
export function formatSpan(days: number): string {
  const abs = Math.abs(days);
  if (abs < 14) {
    const whole = Math.max(1, Math.round(abs));
    return `${whole} ${whole === 1 ? 'day' : 'days'}`;
  }
  return `${Math.round(abs / 7)} weeks`;
}

/**
 * The numbers behind whether consolidations run at the limit: since when they have or how much of it the latest day
 * used, and when stake on 0x02 gets to the `next` threshold, if one is left. `pace` names the range's pace.
 */
export function limitDetail(
  latest: CapacityDay,
  fullSince: string | null,
  next: Threshold | undefined,
  pace: string
): string {
  const day = formatDayLabel(latest.day);
  const sentences: string[] = [];
  if (fullSince !== null) {
    sentences.push(`Consolidations have used the whole daily limit since ${formatDayLabel(fullSince)}.`);
    if (latest.waitDays !== null) {
      const wait = formatWaitEpochs(latest.waitDays * EPOCHS_PER_DAY);
      sentences.push(`The median wait for those that joined on ${day} is ${wait}.`);
    }
    if (next && next.atChurn !== null) {
      sentences.push(`If the limit stays full, ${next.label} of stake is on 0x02 by ${formatDate(next.atChurn)}.`);
    }
    return sentences.join(' ');
  }
  sentences.push(`Consolidations used ${Math.round(latest.moved * 100)}% of the daily limit on ${day}.`);
  if (!next) return sentences.join(' ');
  const arrival = next.atPace === null ? 'never reaches 0x02' : `is on 0x02 by ${formatDate(next.atPace)}`;
  sentences.push(`At the ${pace}, ${next.label} of stake ${arrival}.`);
  if (next.atChurn !== null && (next.daysBehind === null || next.daysBehind >= BEHIND_TOLERANCE_DAYS)) {
    const gain = next.daysBehind === null ? '' : `, ${formatSpan(next.daysBehind)} sooner`;
    sentences.push(`Using the whole limit would get there by ${formatDate(next.atChurn)}${gain}.`);
  }
  return sentences.join(' ');
}
