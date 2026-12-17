import type {
  FctStakingProtocolFlowDaily,
  FctStakingProtocolRateDaily,
  FctStakingProtocolWithdrawalQueueDaily,
} from '@/api/types.gen';
import type { Bounds } from '@/hooks/useBounds';
import { getDataVizColors } from '@/utils';
import { completeUtcDays, currentUtcDate } from '@/utils/time';

import {
  NET_FLOW_DAYS,
  QUERY_RETRIES,
  STAKING_NETWORK,
  STAKING_PROTOCOLS,
  STAKING_RANGE_DAYS,
  STAKING_RANGE_OPTIONS,
  type StakingProtocol,
  type StakingRange,
} from '@/pages/ethereum/staking/constants';
import type { StakingDays } from '@/pages/ethereum/staking/hooks/useStakingDays';

const WEI_PER_MICRO_ETH = 10n ** 12n;
const DAY_SECONDS = 86_400;

/** A wei amount, as the API returns it, in ETH; exact to a millionth of an ETH */
export function weiToEth(wei: string | null | undefined): number {
  if (!wei) return 0;
  return Number(BigInt(wei) / WEI_PER_MICRO_ETH) / 1e6;
}

/** Seconds since the epoch at the start of a UTC day */
export const daySeconds = (day: string): number => Date.parse(`${day}T00:00:00Z`) / 1000;

/** Whether a daily row was rebuilt after its day ended, so it covers the whole day */
const isDayComplete = (day: string, updated: number | undefined): boolean =>
  (updated ?? 0) >= daySeconds(day) + DAY_SECONDS;

/**
 * Days filter for the daily staking tables: the range's complete days, the {@link TRAILING_DAYS} before them for
 * trailing sums and for the 30-day net flow while yesterday's row is being rebuilt, and today, whose row holds the
 * latest rate and queue. `all` lists every day.
 */
export function rangeFilter(
  range: StakingRange,
  nowMs: number
): { day_start_date_in_values: string } | { day_start_date_ne: string } {
  const days = STAKING_RANGE_DAYS[range];
  if (days === null) return { day_start_date_ne: '' };
  return {
    day_start_date_in_values: [...completeUtcDays(days + TRAILING_DAYS, nowMs), currentUtcDate(nowMs)].join(','),
  };
}

/**
 * An error once lab's bounds have failed, or failed {@link QUERY_RETRIES} times while still retrying, with none loaded.
 * The app's queries retry forever, so without this a page would wait on its skeleton instead of saying they failed.
 */
export function boundsError(bounds: { data?: unknown; isError: boolean; failureCount: number }): Error | null {
  return !bounds.data && (bounds.isError || bounds.failureCount >= QUERY_RETRIES)
    ? new Error('Could not load which tables this network has')
    : null;
}

/** The range's first day; empty for `all` */
export function rangeStart(range: StakingRange, nowMs: number): string {
  const days = STAKING_RANGE_DAYS[range];
  return days === null ? '' : (completeUtcDays(days, nowMs)[0] ?? '');
}

/** Bounds at or above this are Unix seconds; below it they are block numbers */
const FIRST_TIMESTAMP = 1_000_000_000;

/** Blocks a source may trail the chain head and still count as current: a day, which covers the hourly rebuilds */
const HEAD_LAG_BLOCKS = 7_200;

/** The highest block any block-numbered table in the bounds has reached, the nearest lab sees to the chain head */
function headBlock(bounds: Bounds | undefined): number {
  return Math.max(0, ...Object.values(bounds ?? {}).flatMap(b => (b && b.max < FIRST_TIMESTAMP ? [b.max] : [])));
}

/**
 * Whether the network runs the staking models and every table has bounds reaching back to its start and forward to
 * within a day of now: of the newest block any table has reached for block-numbered tables, of the clock for timed ones
 */
export function covers(
  bounds: Bounds | undefined,
  sources: Array<[table: string, start: number]>,
  network: string | undefined,
  nowMs: number
): boolean {
  if (network !== STAKING_NETWORK) return false;
  const head = headBlock(bounds);
  return sources.every(([table, start]) => {
    const range = bounds?.[table];
    if (!range || range.min > start) return false;
    return start >= FIRST_TIMESTAMP ? range.max >= nowMs / 1000 - DAY_SECONDS : range.max >= head - HEAD_LAG_BLOCKS;
  });
}

/** Whether the network runs the staking models and has started indexing any of the tables, whole or not */
export const isIndexing = (
  bounds: Bounds | undefined,
  sources: Array<[table: string, start: number]>,
  network: string | undefined
): boolean => network === STAKING_NETWORK && sources.some(([table]) => bounds?.[table] !== undefined);

/** One protocol's withdrawal queues summed for a day; every queue of a protocol holds the same token */
export interface QueueDay {
  day: string;
  requests: number;
  requestedAmount: number;
  finalized: number;
  finalizedAmount: number;
  openRequests: number;
  openAmount: number;
  /** Oldest request not yet finalized at the end of the day, in seconds; null when the queue was empty */
  oldestOpen: number | null;
  /** Every queue's row covers the whole day */
  complete: boolean;
}

/** A protocol's queue rows merged per day, oldest first */
export function queueDays(rows: FctStakingProtocolWithdrawalQueueDaily[], protocol: string): QueueDay[] {
  const byDay = new Map<string, QueueDay>();
  for (const row of rows) {
    if (row.protocol !== protocol || !row.day_start_date) continue;
    const day = byDay.get(row.day_start_date) ?? {
      day: row.day_start_date,
      requests: 0,
      requestedAmount: 0,
      finalized: 0,
      finalizedAmount: 0,
      openRequests: 0,
      openAmount: 0,
      oldestOpen: null,
      complete: true,
    };
    day.complete &&= isDayComplete(row.day_start_date, row.updated_date_time);
    day.requests += row.requests ?? 0;
    day.requestedAmount += weiToEth(row.requested_amount_wei);
    day.finalized += row.finalized ?? 0;
    day.finalizedAmount += weiToEth(row.finalized_amount_wei);
    day.openRequests += row.open_requests ?? 0;
    day.openAmount += weiToEth(row.open_amount_wei);
    const oldest = row.oldest_open_request_date_time ?? null;
    if (oldest !== null && (day.oldestOpen === null || oldest < day.oldestOpen)) day.oldestOpen = oldest;
    byDay.set(row.day_start_date, day);
  }
  return [...byDay.values()].sort((a, b) => a.day.localeCompare(b.day));
}

/** One protocol's flows for a day, in ETH */
export interface FlowDay {
  day: string;
  deposited: number;
  paidOut: number;
  net: number;
  complete: boolean;
}

/** A protocol's flow rows, oldest first */
export function flowDays(rows: FctStakingProtocolFlowDaily[], protocol: string): FlowDay[] {
  return rows
    .filter(row => row.protocol === protocol && row.day_start_date)
    .map(row => ({
      day: row.day_start_date ?? '',
      deposited: weiToEth(row.deposited_wei),
      paidOut: weiToEth(row.withdrawal_claimed_wei),
      net: weiToEth(row.net_flow_wei),
      complete: isDayComplete(row.day_start_date ?? '', row.updated_date_time),
    }))
    .sort((a, b) => a.day.localeCompare(b.day));
}

/** A protocol's rate rows, oldest first */
export function rateDays(rows: FctStakingProtocolRateDaily[], protocol: string): FctStakingProtocolRateDaily[] {
  return rows
    .filter(row => row.protocol === protocol && row.day_start_date)
    .sort((a, b) => (a.day_start_date ?? '').localeCompare(b.day_start_date ?? ''));
}

/**
 * Net ETH flow over the last {@link NET_FLOW_DAYS} complete days. Null unless they run day after day and end yesterday,
 * or the day before while yesterday's row is still being rebuilt.
 */
export function recentNetFlow(days: FlowDay[], nowMs: number): number | null {
  const recent = completeDays(days).slice(-NET_FLOW_DAYS);
  const first = recent[0];
  const last = recent.at(-1);
  if (!first || !last || recent.length < NET_FLOW_DAYS) return null;
  if (daySeconds(last.day) - daySeconds(first.day) !== (NET_FLOW_DAYS - 1) * DAY_SECONDS) return null;
  if (last.day < (completeUtcDays(2, nowMs)[0] ?? '')) return null;
  return recent.reduce((sum, d) => sum + d.net, 0);
}

/** Whether a part of a page can show: its history is whole, it is still being indexed, or the network has none */
export type GateState = 'ready' | 'indexing' | 'none';

/** A protocol's latest figures; a part is null unless its gate is ready */
export interface ProtocolSummary {
  protocol: StakingProtocol;
  rate: FctStakingProtocolRateDaily | null;
  /** Latest day of the queue; null for protocols without one */
  queue: QueueDay | null;
  /** Net ETH flow over the last {@link NET_FLOW_DAYS} complete days */
  netFlow: number | null;
  rates: GateState;
  flows: GateState;
}

/** Each protocol's latest rate, queue and net flow from the daily rows, for the parts whose gates are ready */
export function summarize(
  protocol: StakingProtocol,
  data: Pick<StakingDays, 'rates' | 'flows' | 'queues'>,
  gates: { rates: GateState; flows: GateState },
  nowMs: number
): ProtocolSummary {
  const flowsReady = gates.flows === 'ready';
  return {
    protocol,
    rate: gates.rates === 'ready' ? (rateDays(data.rates, protocol.id).at(-1) ?? null) : null,
    queue: flowsReady && !protocol.noQueue ? (queueDays(data.queues, protocol.id).at(-1) ?? null) : null,
    netFlow: flowsReady ? recentNetFlow(flowDays(data.flows, protocol.id), nowMs) : null,
    rates: gates.rates,
    flows: gates.flows,
  };
}

/** Days whose rows cover the whole day, dropping today's and any not rebuilt since their day ended */
export const completeDays = <T extends { complete: boolean }>(days: T[]): T[] => days.filter(d => d.complete);

/** Daily rows that cover their whole day */
export const completeRows = <T extends { day_start_date?: string; updated_date_time?: number }>(rows: T[]): T[] =>
  rows.filter(r => isDayComplete(r.day_start_date ?? '', r.updated_date_time));

/** A count with thousands separators */
export const formatCount = (value: number | undefined): string => (value ?? 0).toLocaleString('en-US');

/** A yearly rate as a percentage, "2.58%" */
export const formatApr = (apr: number | null | undefined): string =>
  apr === null || apr === undefined ? '-' : `${(apr * 100).toFixed(2)}%`;

/** An amount with its unit, whole above 100 and to two decimals below */
export function formatAmount(value: number, unit: string): string {
  const digits = Math.abs(value) >= 100 ? 0 : 2;
  return `${value.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })} ${unit}`;
}

/** A signed ETH amount, "+1,204 ETH" or "−56 ETH" */
export function formatSignedEth(value: number): string {
  const rounded = Math.round(value);
  if (rounded === 0) return '0 ETH';
  return `${rounded > 0 ? '+' : '−'}${Math.abs(rounded).toLocaleString('en-US')} ETH`;
}

/** Seconds as hours below two days and days above, "18.5 h" or "3.2 days" */
export function formatWait(seconds: number): string {
  const hours = Math.max(0, seconds) / 3_600;
  return hours < 48 ? `${hours.toFixed(1)} h` : `${(hours / 24).toFixed(1)} days`;
}

/** Time from a moment to now, "10.2 days" */
export const formatAge = (seconds: number, nowMs: number): string => formatWait(nowMs / 1000 - seconds);

/** The middle value, or the mean of the two middle values; null for none */
export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? (sorted[mid] ?? null) : ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
}

/** A protocol's colour, fixed by its place in the protocol list so it matches on every chart */
export function protocolColor(id: string): string | undefined {
  const palette = getDataVizColors().CHART_CATEGORICAL_COLORS;
  return palette[STAKING_PROTOCOLS.findIndex(p => p.id === id)];
}

/** The range options, with the others disabled while the chosen range loads */
export const rangeOptions = (
  range: StakingRange,
  loading: boolean
): Array<{ value: StakingRange; label: string; disabled: boolean }> =>
  STAKING_RANGE_OPTIONS.map(o => ({ ...o, disabled: loading && o.value !== range }));

/** Days the net flow sums over once the range is long enough that single days can't be read */
export const TRAILING_DAYS = 7;

/**
 * Each day's net flow summed with the days before it over {@link TRAILING_DAYS} days, oldest first; null until a day
 * has that many consecutive days behind it
 */
export function trailingNetFlow(days: FlowDay[]): Array<{ day: string; net: number | null }> {
  return days.map((d, i) => {
    const first = days[i - TRAILING_DAYS + 1];
    if (!first || daySeconds(d.day) - daySeconds(first.day) !== (TRAILING_DAYS - 1) * DAY_SECONDS) {
      return { day: d.day, net: null };
    }
    return { day: d.day, net: days.slice(i - TRAILING_DAYS + 1, i + 1).reduce((sum, x) => sum + x.net, 0) };
  });
}

/**
 * Grid classes for a strip of `count` stats that leave no empty cell: columns that divide the count, or a last cell
 * spanning the gap. Each class is written out whole so Tailwind finds it.
 */
export const getStatsGridClass = (count: number): string => {
  switch (count) {
    case 3:
      return 'grid grid-cols-1 sm:grid-cols-3';
    case 5:
      return 'grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 *:last:col-span-2 md:*:last:col-span-2 xl:*:last:col-span-1';
    case 6:
      return 'grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6';
    case 7:
      return 'grid grid-cols-2 md:grid-cols-4 *:last:col-span-2';
    default:
      return 'grid grid-cols-2 md:grid-cols-4';
  }
};
