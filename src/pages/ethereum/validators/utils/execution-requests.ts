import type { FctExecutionRequestOutcome, FctExecutionRequestOutcomeDaily } from '@/api/types.gen';
import { completeBucketEnd, toUtcDate } from '@/utils/time';

const DAY = 86_400;

/** Request types the page covers, in the order it shows them. Deposits are left out: they always join the queue */
export const REQUEST_TYPES = ['exit_request', 'withdrawal_request', 'consolidation', 'switch_to_compounding'] as const;
export type RequestType = (typeof REQUEST_TYPES)[number];

export const REQUEST_TYPE_LABELS: Record<RequestType, string> = {
  exit_request: 'Exit requests',
  withdrawal_request: 'Partial withdrawal requests',
  consolidation: 'Consolidation requests',
  switch_to_compounding: 'Switch to 0x02 requests',
};

export const REQUEST_TYPE_SINGULAR: Record<RequestType, string> = {
  exit_request: 'Exit',
  withdrawal_request: 'Partial withdrawal',
  consolidation: 'Consolidation',
  switch_to_compounding: 'Switch to 0x02',
};

/** The first check each rejected request failed, in the order the consensus specs check them */
const REJECTION_REASON_LABELS: Record<string, string> = {
  unknown_validator: 'No validator with this pubkey',
  unknown_target: 'No target with this pubkey',
  source_address_mismatch: "Sender isn't the withdrawal address",
  not_active: 'Validator not active',
  target_not_active: 'Target not active',
  already_exiting: 'Already exiting',
  target_exiting: 'Target exiting',
  not_active_long_enough: 'Active for under 256 epochs',
  pending_withdrawals: 'Partial withdrawal still queued',
  not_compounding: 'Not on 0x02 credentials',
  insufficient_effective_balance: 'Effective balance under 32 ETH',
  no_excess_balance: 'Nothing above 32 ETH to withdraw',
  already_compounding: 'Already on 0x02 credentials',
  target_not_compounding: 'Target not on 0x02 credentials',
  consolidation_churn_too_low: 'Consolidation churn too low',
};

/**
 * Each reason's slot in the chart palette, so it keeps its colour whichever type or range is shown. Reasons that can
 * appear for the same request type get different hues, and none is green, which marks requests that took effect.
 */
const REASON_COLOR_INDEX: Record<string, number> = {
  unknown_validator: 0,
  unknown_target: 14,
  source_address_mismatch: 2,
  not_active: 3,
  target_not_active: 12,
  already_exiting: 4,
  target_exiting: 11,
  not_active_long_enough: 7,
  pending_withdrawals: 9,
  not_compounding: 8,
  insufficient_effective_balance: 9,
  no_excess_balance: 13,
  already_compounding: 11,
  target_not_compounding: 8,
  consolidation_churn_too_low: 13,
};

export const rejectionReasonColor = (reason: string, palette: readonly string[]): string | undefined =>
  palette[REASON_COLOR_INDEX[reason] ?? 0];

export const rejectionReasonLabel = (reason: string): string => REJECTION_REASON_LABELS[reason] ?? reason;

interface RequestTypeSummary {
  /** Requests whose outcome was decided in the range: applied, rejected or unknown */
  sent: number;
  applied: number;
  /** Requests the chain may have applied: its state snapshots can't tell */
  unknown: number;
  /** Rejection reasons, most frequent first */
  reasons: string[];
  /** One entry per day in `days`, zero where the table has no row */
  byDay: { day: string; applied: number; unknown: number; rejected: Record<string, number> }[];
}

/**
 * Totals and per-day outcomes for each request type over `days`, from the daily outcome rows. Rows outside `days`
 * and deposits are ignored.
 */
export function summarizeOutcomes(
  rows: FctExecutionRequestOutcomeDaily[],
  days: string[]
): Record<RequestType, RequestTypeSummary> {
  const dayIndex = new Map(days.map((day, i) => [day, i]));
  const empty = (): RequestTypeSummary => ({
    sent: 0,
    applied: 0,
    unknown: 0,
    reasons: [],
    byDay: days.map(day => ({ day, applied: 0, unknown: 0, rejected: {} })),
  });
  const summary: Record<RequestType, RequestTypeSummary> = {
    exit_request: empty(),
    withdrawal_request: empty(),
    consolidation: empty(),
    switch_to_compounding: empty(),
  };
  const reasonTotals = new Map<RequestType, Map<string, number>>(REQUEST_TYPES.map(type => [type, new Map()]));

  for (const row of rows) {
    const type = row.request_type as RequestType;
    const i = dayIndex.get(row.day_start_date ?? '');
    const s = summary[type];
    const count = row.request_count ?? 0;
    if (!s || i === undefined || count === 0) continue;
    const day = s.byDay[i];
    if (!day) continue;
    s.sent += count;
    if (row.status === 'applied') {
      s.applied += count;
      day.applied += count;
    } else if (row.status === 'rejected') {
      const reason = row.rejection_reason ?? '';
      day.rejected[reason] = (day.rejected[reason] ?? 0) + count;
      const totals = reasonTotals.get(type);
      totals?.set(reason, (totals.get(reason) ?? 0) + count);
    } else {
      s.unknown += count;
      day.unknown += count;
    }
  }

  for (const type of REQUEST_TYPES) {
    summary[type].reasons = [...(reasonTotals.get(type) ?? [])].sort((a, b) => b[1] - a[1]).map(([reason]) => reason);
  }
  return summary;
}

export interface RejectedSender {
  sourceAddress: string;
  requestType: RequestType;
  rejectionReason: string;
  requests: number;
  /** Distinct pubkeys the requests named */
  validators: number;
}

/** Rejected requests grouped by sender, request type and reason, most requests first. A request read twice counts once */
export function groupRejectedSenders(rows: FctExecutionRequestOutcome[]): RejectedSender[] {
  const requests = new Map(
    rows.map(row => [`${row.slot_start_date_time}:${row.request_type}:${row.position_in_block}`, row])
  );

  const groups = new Map<string, RejectedSender & { pubkeys: Set<string> }>();
  for (const row of requests.values()) {
    if (row.status !== 'rejected' || !row.source_address) continue;
    const requestType = row.request_type as RequestType;
    if (!REQUEST_TYPES.includes(requestType)) continue;
    const rejectionReason = row.rejection_reason ?? '';
    const key = `${row.source_address}:${requestType}:${rejectionReason}`;
    const group = groups.get(key) ?? {
      sourceAddress: row.source_address,
      requestType,
      rejectionReason,
      requests: 0,
      validators: 0,
      pubkeys: new Set<string>(),
    };
    group.requests += 1;
    group.pubkeys.add(row.validator_pubkey ?? '');
    groups.set(key, group);
  }

  return [...groups.values()]
    .map(({ pubkeys, ...group }) => ({ ...group, validators: pubkeys.size }))
    .sort((a, b) => b.requests - a.requests || a.sourceAddress.localeCompare(b.sourceAddress));
}

/**
 * The complete UTC days of the last `windowDays` (all of them for null) that a table's bounds cover in full, oldest
 * first. A day the table has only partly processed, at either end, is left out.
 */
export function coveredDays(
  windowDays: number | null,
  bounds: { min: number; max: number },
  nowMs: number = Date.now()
): string[] {
  const end = Math.min(completeBucketEnd('day', nowMs), Math.floor(bounds.max / DAY) * DAY);
  const firstCovered = Math.ceil(bounds.min / DAY) * DAY;
  const start =
    windowDays === null ? firstCovered : Math.max(firstCovered, completeBucketEnd('day', nowMs) - windowDays * DAY);
  const days: string[] = [];
  for (let day = start; day < end; day += DAY) days.push(toUtcDate(day));
  return days;
}
