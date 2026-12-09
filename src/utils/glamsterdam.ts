import { z } from 'zod';

import type { Network } from '@/hooks/useConfig';
import { epochToTimestamp } from './beacon';
import { completeBucketEnd, toUtcDate } from './time';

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
  const from = toUtcDate(today - days * DAY);
  return { from: floor && floor > from ? floor : from, to: toUtcDate(today - DAY) };
}

/** Every complete UTC day from the day after the fork to yesterday */
export function sinceFork(activation: GlamsterdamActivation, nowMs: number = Date.now()): DaySpan {
  return { from: shiftDay(activation.day, 1), to: toUtcDate(completeBucketEnd('day', nowMs) - DAY) };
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

/** Range of a Glamsterdam page; `all` starts the day after the fork */
export type GlamsterdamWindow = '7d' | '30d' | '90d' | 'all';

export const glamsterdamSearchSchema = z.object({
  t: z.enum(['7d', '30d', '90d', 'all']).optional().catch(undefined),
});

export const GLAMSTERDAM_WINDOW_OPTIONS = [
  { value: '7d', label: '7d' },
  { value: '30d', label: '30d' },
  { value: '90d', label: '90d' },
  { value: 'all', label: 'All' },
] as const;

const WINDOW_DAYS: Record<GlamsterdamWindow, number | null> = { '7d': 7, '30d': 30, '90d': 90, all: null };

/** The complete days a window covers, never before the fork */
export function glamsterdamSpan(
  window: GlamsterdamWindow,
  activation: GlamsterdamActivation,
  nowMs: number = Date.now()
): DaySpan {
  const days = WINDOW_DAYS[window];
  return days === null ? sinceFork(activation, nowMs) : lastCompleteDays(days, activation.day, nowMs);
}
