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

const HOUR = 3_600;

/** Whether a Glamsterdam page charts one row a UTC day, or one a UTC hour to watch a fork */
export type GlamsterdamGrain = 'day' | 'hour';

/**
 * A chart bucket: a UTC day ("2026-12-15") or the start of a UTC hour ("2026-12-15T19:00"). Both sort as strings, and
 * an hour compares with days as the day it falls in.
 */
export type BucketKey = string;

/** A span of buckets, both ends included: days, or hours from `glamsterdamHourSpan` */
export interface BucketSpan {
  from: BucketKey;
  to: BucketKey;
}

/** Hourly charts cover at most this many days */
const HOURLY_DAYS = 7;

/** The key of the UTC hour that holds `seconds` */
export const hourKey = (seconds: number): BucketKey =>
  new Date(Math.floor(seconds / HOUR) * HOUR * 1000).toISOString().slice(0, 16);

/** Whether a bucket or span is hours rather than days */
export const isHourly = (bucket: BucketKey | BucketSpan): boolean =>
  (typeof bucket === 'string' ? bucket : bucket.from).length > 10;

/** Unix seconds a bucket starts at */
export const bucketSeconds = (bucket: BucketKey): number =>
  Date.parse(isHourly(bucket) ? `${bucket}:00Z` : `${bucket}T00:00:00Z`) / 1000;

/** The bucket of a daily or hourly rollup row */
export const rowBucket = (row: { day_start_date?: string; hour_start_date_time?: number }): BucketKey =>
  row.hour_start_date_time === undefined ? (row.day_start_date ?? '') : hourKey(row.hour_start_date_time);

/** Every bucket of a span, oldest first */
export function spanBuckets(span: BucketSpan): BucketKey[] {
  if (!isHourly(span)) return spanDays(span);
  const hours: BucketKey[] = [];
  for (let start = bucketSeconds(span.from); start <= bucketSeconds(span.to); start += HOUR) hours.push(hourKey(start));
  return hours;
}

/** "Dec 15 '26" for a day, "Dec 15 19:00" for an hour, in UTC */
export function bucketLabel(bucket: BucketKey): string {
  if (!isHourly(bucket)) return formatDayLabel(bucket);
  const day = new Date(bucketSeconds(bucket) * 1000).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
  return `${day} ${bucket.slice(11)}`;
}

/**
 * Whether a window charts hours once the fork has activated: whenever its data covers a week or less, so the 7-day
 * window, and a longer one until it holds more than a week of complete days after the fork
 */
export const hourlyWindow = (window: GlamsterdamWindow, activation: GlamsterdamActivation, nowMs: number): boolean => {
  if (nowMs / 1000 < activation.timestamp) return false;
  const days = glamsterdamSpan(window, activation, nowMs);
  return window === '7d' || !days || spanDays(days).length <= HOURLY_DAYS;
};

/** The first day a window longer than 7 days charts days: once more than a week of complete days after the fork is in */
export const firstDailyDay = (activation: GlamsterdamActivation): string =>
  shiftDay(firstForkDay(activation), HOURLY_DAYS + 1);

/** The start of the first of the last 7 days of complete hours */
const lastHoursFrom = (nowMs: number): number => completeBucketEnd('hour', nowMs) - HOURLY_DAYS * 24 * HOUR;

/**
 * The complete hours since the fork's hour, at most the last week of them. The fork's hour is partly before the fork,
 * but the tables only have Glamsterdam rows from the fork on. Null until the fork's hour has ended.
 */
export function glamsterdamHourSpan(activation: GlamsterdamActivation, nowMs: number): BucketSpan | null {
  return hourSpan(Math.max(activation.timestamp, lastHoursFrom(nowMs)), Infinity, nowMs);
}

/** The complete hours from the one holding `from` to the one holding `to` (unix seconds); null when none has ended */
export function hourSpan(from: number, to: number, nowMs: number): BucketSpan | null {
  const first = Math.floor(from / HOUR) * HOUR;
  const last = Math.min(Math.floor(to / HOUR) * HOUR, completeBucketEnd('hour', nowMs) - HOUR);
  return first <= last ? { from: hourKey(first), to: hourKey(last) } : null;
}

/**
 * Query bounds for a span of hours, through the hour in progress so that `withoutNewestHour` can tell a table's
 * newest hour, which it drops, from a complete one.
 */
export const hourBounds = (
  span: BucketSpan
): { hour_start_date_time_gte: number; hour_start_date_time_lte: number } => ({
  hour_start_date_time_gte: bucketSeconds(span.from),
  hour_start_date_time_lte: bucketSeconds(span.to) + HOUR,
});

/**
 * Hourly rows without the table's newest hour. A table fills in order, so only its newest hour can be short, and
 * it stays short until the next hour's row is written.
 */
export function withoutNewestHour<T extends { day_start_date?: string; hour_start_date_time?: number }>(
  rows: T[]
): T[] {
  const newest = Math.max(...rows.map(row => row.hour_start_date_time ?? -Infinity));
  return rows.filter(row => row.hour_start_date_time !== newest);
}

/** "Oct 7 '26 to Oct 13 '26", "Dec 15 19:00 to Dec 16 08:00 UTC" for hours, or one bucket's label */
export function spanLabel({ from, to }: BucketSpan): string {
  const label = from === to ? bucketLabel(from) : `${bucketLabel(from)} to ${bucketLabel(to)}`;
  return isHourly(from) ? `${label} UTC` : label;
}

/**
 * Category axis labels for buckets: each bucket's UTC day, so hours tick on day boundaries like days do, and for hours
 * a tooltip heading naming the hour ("Dec 15 19:00 UTC")
 */
export const bucketAxis = (buckets: BucketKey[]): { labels: string[]; tooltipLabels?: string[] } => ({
  labels: buckets.map(bucket => formatDayLabel(bucket.slice(0, 10))),
  tooltipLabels: buckets.some(isHourly) ? buckets.map(bucket => `${bucketLabel(bucket)} UTC`) : undefined,
});

/** Blocks of a daily or hourly gas split row whose transactions reported a split, which its gas figures cover */
export const splitBlocks = (row: { block_count?: number; no_split_block_count?: number } | undefined): number =>
  (row?.block_count ?? 0) - (row?.no_split_block_count ?? 0);

/** `part` as a percent of `whole` to two decimals; null without a whole */
export const percentOf = (part: number | undefined, whole: number | undefined): number | null =>
  whole ? Number((((part ?? 0) / whole) * 100).toFixed(2)) : null;

/**
 * Retries for queries on the Glamsterdam tables. Lab's query client retries without end so pages recover when the
 * API does, but a table listed in the bounds that the API doesn't serve yet would then hold its page on a skeleton,
 * so these give up after a few tries and show the error.
 */
export const GLAMSTERDAM_RETRY = 3;
