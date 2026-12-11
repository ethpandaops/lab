import type { Network } from '@/hooks/useConfig';
import { epochToTimestamp } from './beacon';
import { completeBucketEnd, formatDayLabel, toUtcDate } from './time';

const DAY = 86_400;

/** Glamsterdam (Gloas) on one network: its activation epoch, time (Unix seconds) and UTC day */
export interface GlamsterdamActivation {
  epoch: number;
  timestamp: number;
  day: string;
}

/**
 * When the network activates Glamsterdam, from the Gloas fork in its config; null when the config does not schedule
 * it.
 */
export function glamsterdamActivation(network: Network | null | undefined): GlamsterdamActivation | null {
  const gloas = network?.forks?.consensus?.gloas;
  if (!network || !gloas) return null;
  const timestamp = gloas.timestamp ?? epochToTimestamp(gloas.epoch, network.genesis_time);
  return { epoch: gloas.epoch, timestamp, day: toUtcDate(timestamp) };
}

/** A span of complete UTC days, both ends included, as `day_start_date` filters take them */
export interface DaySpan {
  from: string;
  to: string;
}

/** `days` complete UTC days ending yesterday, never starting before `floor` when one is given */
export function lastCompleteDays(days: number, floor?: string, nowMs: number = Date.now()): DaySpan {
  const today = completeBucketEnd('day', nowMs);
  const from = Number.isFinite(days) ? toUtcDate(today - days * DAY) : '';
  return { from: floor && floor > from ? floor : from, to: toUtcDate(today - DAY) };
}

/** The UTC day `by` days after `day` (before it when negative) */
export function shiftDay(day: string, by: number): string {
  return toUtcDate(Date.parse(`${day}T00:00:00Z`) / 1000 + by * DAY);
}

/** Every UTC day of a span, oldest first */
export function spanDays({ from, to }: DaySpan): string[] {
  const days: string[] = [];
  for (let day = from; day <= to; day = shiftDay(day, 1)) days.push(day);
  return days;
}

/** The first complete UTC day after the fork; the fork day itself is partly before it */
export const firstForkDay = (activation: GlamsterdamActivation): string => shiftDay(activation.day, 1);

/** Range of a Glamsterdam page */
export type GlamsterdamWindow = '7d' | '30d' | '90d' | 'all';

const WINDOW_DAYS: Record<GlamsterdamWindow, number | null> = { '7d': 7, '30d': 30, '90d': 90, all: null };

/**
 * The complete days a window covers, from the day after the fork at the earliest, so every window leaves out the
 * fork day, which is partly before the fork. Null until the fork has a complete day after it.
 */
export function glamsterdamSpan(
  window: GlamsterdamWindow,
  activation: GlamsterdamActivation,
  nowMs: number
): DaySpan | null {
  const days = WINDOW_DAYS[window];
  const span = lastCompleteDays(days ?? Infinity, firstForkDay(activation), nowMs);
  return span.from <= span.to ? span : null;
}

/**
 * The days of `days` from the first one with data. When the data starts after the first day of `days`, tracing began
 * on that first day with data, so it is left out too if it has under three quarters of the median day's blocks: its
 * averages and annualised figures cover only the part of the day after tracing began.
 */
export function tracedDays(days: string[], blocksByDay: ReadonlyMap<string, number>): string[] {
  const start = days.findIndex(day => blocksByDay.has(day));
  if (start < 0) return [];
  const counts = days
    .slice(start)
    .map(day => blocksByDay.get(day))
    .filter((count): count is number => count !== undefined)
    .sort((a, b) => a - b);
  const median = counts[Math.floor(counts.length / 2)] ?? 0;
  const partial = start > 0 && counts.length > 1 && (blocksByDay.get(days[start] ?? '') ?? 0) < median * 0.75;
  return days.slice(partial ? start + 1 : start);
}

/** "Oct 7 '26 to Oct 13 '26" */
export const spanLabel = ({ from, to }: DaySpan): string => `${formatDayLabel(from)} to ${formatDayLabel(to)}`;

/** `part` as a percent of `whole` to two decimals; null without a whole */
export const percentOf = (part: number | undefined, whole: number | undefined): number | null =>
  whole ? Number((((part ?? 0) / whole) * 100).toFixed(2)) : null;

/**
 * Retries for queries on the Glamsterdam tables. Lab's query client retries without end so pages recover when the
 * API does, but a table listed in the bounds that the API doesn't serve yet would then hold its page on a skeleton,
 * so these give up after a few tries and show the error.
 */
export const GLAMSTERDAM_RETRY = 3;
