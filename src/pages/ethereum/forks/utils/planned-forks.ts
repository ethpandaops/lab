import type { Network } from '@/hooks/useConfig';
import { epochToTimestamp } from '@/utils/beacon';
import { formatDay } from './format-day';

const DAY = 86_400;
/** Schedules give a fork without a date an epoch near 2^64 */
export const FAR_FUTURE = 2 ** 53;

export const FORK_NAMES = { gloas: 'Glamsterdam', heze: 'Heze', izar: 'Izar' } as const;
export type PlannedForkName = keyof typeof FORK_NAMES;

/**
 * Where a fork stands: live, scheduled for a time that is agreed, aimed at a day that isn't, or without a date, which a
 * target that went by without the fork is too
 */
export type ForkStanding = 'live' | 'scheduled' | 'target' | 'undated';

export interface PlannedFork {
  name: PlannedForkName;
  standing: ForkStanding;
  /** Unix seconds: the time it activates or, for a target, the middle of its day. Undefined without a date */
  at?: number;
}

/** How many other dates have been discussed for the network's forks, as sets that belong together */
export function countAlternatives(network: Network): number {
  return Math.max(0, ...(network.planned_forks ?? []).map(fork => fork.alternatives?.length ?? 0));
}

/**
 * A fork's date at `now` (Unix seconds). The network's fork schedule wins over the dates in lab-backend's config.
 * `alternative` takes another of the dates discussed for a target: 0 is the target itself, 1 the first alternative.
 */
export function plannedFork(network: Network, name: PlannedForkName, now: number, alternative = 0): PlannedFork {
  const agreed = (at: number): PlannedFork => ({ name, standing: at <= now ? 'live' : 'scheduled', at });

  const scheduled = network.forks.consensus?.[name];
  if (scheduled && scheduled.epoch < FAR_FUTURE) {
    return agreed(scheduled.timestamp ?? epochToTimestamp(scheduled.epoch, network.genesis_time));
  }

  const planned = network.planned_forks?.find(fork => fork.name === name);
  if (!planned) return { name, standing: 'undated' };
  if (planned.confirmed) return agreed(planned.timestamp);

  const day = Math.floor((planned.alternatives?.[alternative - 1] ?? planned.timestamp) / DAY) * DAY;
  return now < day + DAY ? { name, standing: 'target', at: day + DAY / 2 } : { name, standing: 'undated' };
}

/** "~Jan 27" for a target, "Jan 27" for a day that is agreed */
export function formatForkDay({ standing, at }: PlannedFork): string {
  return at === undefined ? '' : `${standing === 'target' ? '~' : ''}${formatDay(at)}`;
}

/** UTC days from `now` to the day of `at`: 1 for tomorrow, whatever the time */
export function daysUntil(at: number, now: number): number {
  return Math.floor(at / DAY) - Math.floor(now / DAY);
}
