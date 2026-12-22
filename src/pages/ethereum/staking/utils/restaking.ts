import type { FctEigenlayerDaily, IntEigenlayerSlashingEvent } from '@/api/types.gen';
import { toUtcDate } from '@/utils/time';

/** One OperatorSlashed event: an AVS operator set slashing an operator across one or more strategies */
export interface Slashing {
  key: string;
  time: number;
  operator: string;
  avs: string;
  description: string;
  transactionHash: string;
}

/** OperatorSlashed rows, one per strategy, merged into one row per event, newest first */
export function slashingEvents(rows: IntEigenlayerSlashingEvent[]): Slashing[] {
  const events = new Map<string, Slashing>();
  for (const row of rows) {
    const key = `${row.transaction_hash}:${row.log_index}`;
    if (events.has(key)) continue;
    events.set(key, {
      key,
      time: row.event_date_time ?? 0,
      operator: row.operator ?? '',
      avs: row.avs ?? '',
      description: row.description ?? '',
      transactionHash: row.transaction_hash ?? '',
    });
  }
  return [...events.values()].sort((a, b) => b.time - a.time || a.key.localeCompare(b.key));
}

/** Days the proven balance's change covers */
export const BALANCE_CHANGE_DAYS = 30;

/**
 * Change in proven balance, in ETH, from the day {@link BALANCE_CHANGE_DAYS} days before the latest one to the latest;
 * null without a row for that day
 */
export function balanceChange(days: FctEigenlayerDaily[]): number | null {
  const latest = days.at(-1);
  if (!latest?.day_start_date) return null;
  const then = toUtcDate(Date.parse(`${latest.day_start_date}T00:00:00Z`) / 1000 - BALANCE_CHANGE_DAYS * 86_400);
  const before = days.find(d => d.day_start_date === then);
  if (!before) return null;
  return ((latest.restaked_balance_gwei ?? 0) - (before.restaked_balance_gwei ?? 0)) / 1e9;
}

/**
 * Whether the daily table reaches yesterday or today. A build that ran before its sources caught up ends early, and
 * its totals would read as current.
 */
export function isCurrent(days: FctEigenlayerDaily[], nowMs: number): boolean {
  const last = days.at(-1)?.day_start_date;
  return last !== undefined && last >= toUtcDate(Math.floor(nowMs / 1000) - 86_400);
}
