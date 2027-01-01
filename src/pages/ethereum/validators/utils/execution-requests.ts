import type { FctExecutionRequestOutcome, FctExecutionRequestRejectedTransaction } from '@/api/types.gen';
import { completeBucketEnd } from '@/utils/time';

const GRAIN_SECONDS = { hour: 3600, day: 86_400 } as const;

/** Request types the page covers, in the order it shows them */
export const REQUEST_TYPES = [
  'exit_request',
  'consolidation',
  'withdrawal_request',
  'switch_to_compounding',
  'deposit',
] as const;
export type RequestType = (typeof REQUEST_TYPES)[number];

export const REQUEST_TYPE_SINGULAR: Record<RequestType, string> = {
  exit_request: 'Exit',
  withdrawal_request: 'Partial withdrawal',
  consolidation: 'Consolidation',
  switch_to_compounding: 'Switch to 0x02',
  deposit: 'Deposit',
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
  invalid_deposit: 'Invalid signature',
};

export const rejectionReasonLabel = (reason: string): string => REJECTION_REASON_LABELS[reason] ?? reason;

/** How many requests of a type had one outcome in the hour or day that starts at `start`, in unix seconds */
export interface OutcomeCount {
  start: number;
  request_type?: string;
  status?: string;
  rejection_reason?: string;
  request_count?: number;
}

/** What became of some requests of one type */
export interface Outcomes {
  applied: number;
  /** Named a validator, but failed a check */
  failed: number;
  /** Named a validator that doesn't exist */
  junk: number;
  /** The chain may have applied them: its state snapshots can't tell */
  unknown: number;
  /** The failed ones by the check they failed */
  reasons: Record<string, number>;
}

/** Outcomes decided between two times, in unix seconds */
export interface OutcomeBucket extends Outcomes {
  from: number;
  to: number;
}

const JUNK_REASON = 'unknown_validator';

/**
 * The type a request counts as. A consolidation with one key as source and target asks to switch to compounding, and
 * the table files it as one. When no validator has that key it is a junk consolidation: it could not switch anything.
 */
const requestTypeOf = (row: { request_type?: string; rejection_reason?: string }): string | undefined =>
  row.request_type === 'switch_to_compounding' && row.rejection_reason === JUNK_REASON
    ? 'consolidation'
    : row.request_type;

/** Several outcomes as one */
export function sumOutcomes(list: readonly Outcomes[]): Outcomes {
  const sum: Outcomes = { applied: 0, failed: 0, junk: 0, unknown: 0, reasons: {} };
  for (const { applied, failed, junk, unknown, reasons } of list) {
    sum.applied += applied;
    sum.failed += failed;
    sum.junk += junk;
    sum.unknown += unknown;
    for (const [reason, count] of Object.entries(reasons)) sum.reasons[reason] = (sum.reasons[reason] ?? 0) + count;
  }
  return sum;
}

/**
 * Each request type's outcomes in the hours or days that start at `starts`, zero where the table has no row. Rows
 * outside them are ignored.
 */
export function bucketOutcomes(
  rows: OutcomeCount[],
  grain: 'hour' | 'day',
  starts: number[]
): Record<RequestType, OutcomeBucket[]> {
  const index = new Map(starts.map((start, i) => [start, i]));
  const empty = (): OutcomeBucket[] =>
    starts.map(from => ({ from, to: from + GRAIN_SECONDS[grain], ...sumOutcomes([]) }));
  const byType: Record<RequestType, OutcomeBucket[]> = {
    exit_request: empty(),
    consolidation: empty(),
    withdrawal_request: empty(),
    switch_to_compounding: empty(),
    deposit: empty(),
  };
  for (const row of rows) {
    const bucket = byType[requestTypeOf(row) as RequestType]?.[index.get(row.start) ?? -1];
    const count = row.request_count ?? 0;
    if (!bucket || count === 0) continue;
    const reason = row.rejection_reason ?? '';
    if (row.status === 'applied') bucket.applied += count;
    else if (row.status !== 'rejected') bucket.unknown += count;
    else if (reason === JUNK_REASON) bucket.junk += count;
    else {
      bucket.failed += count;
      bucket.reasons[reason] = (bucket.reasons[reason] ?? 0) + count;
    }
  }
  return byType;
}

/** Failed requests by reason, most first */
export const reasonsByCount = (reasons: Record<string, number>): [reason: string, count: number][] =>
  Object.entries(reasons).sort((a, b) => b[1] - a[1]);

export interface RejectedSender {
  /**
   * The account that signed the transactions, or the requests' source address while that isn't known. A deposit's
   * withdrawal credentials, since a deposit doesn't name its sender
   */
  sender: string;
  /** The addresses the requests came from, most requests first: the sender itself, or contracts it called */
  sources: [address: string, requests: number][];
  requestType: RequestType;
  rejectionReason: string;
  requests: number;
  /** Distinct pubkeys the requests named */
  validators: number;
}

/** What tells a request apart in both tables */
const requestKey = (row: FctExecutionRequestOutcome | FctExecutionRequestRejectedTransaction): string =>
  `${row.slot_start_date_time}:${row.request_type}:${row.position_in_block}`;

/** Rejected requests grouped by sender, request type and reason, most requests first. A request read twice counts once */
export function groupRejectedSenders(
  rows: FctExecutionRequestOutcome[],
  transactions: FctExecutionRequestRejectedTransaction[]
): RejectedSender[] {
  const requests = new Map(rows.map(row => [requestKey(row), row]));
  const accounts = new Map(transactions.map(row => [requestKey(row), row.from_address]));

  const groups = new Map<
    string,
    Omit<RejectedSender, 'sources'> & { pubkeys: Set<string>; sources: Map<string, number> }
  >();
  for (const row of requests.values()) {
    const source = row.request_type === 'deposit' ? row.withdrawal_credentials : row.source_address;
    const sender = accounts.get(requestKey(row)) || source;
    if (row.status !== 'rejected' || !source || !sender) continue;
    const requestType = requestTypeOf(row) as RequestType;
    if (!REQUEST_TYPES.includes(requestType)) continue;
    const rejectionReason = row.rejection_reason ?? '';
    const key = `${sender}:${requestType}:${rejectionReason}`;
    const group = groups.get(key) ?? {
      sender,
      requestType,
      rejectionReason,
      requests: 0,
      validators: 0,
      sources: new Map<string, number>(),
      pubkeys: new Set<string>(),
    };
    group.requests += 1;
    group.sources.set(source, (group.sources.get(source) ?? 0) + 1);
    group.pubkeys.add(row.validator_pubkey ?? '');
    groups.set(key, group);
  }

  return [...groups.values()]
    .map(({ pubkeys, sources, ...group }) => ({
      ...group,
      sources: [...sources].sort((a, b) => b[1] - a[1]),
      validators: pubkeys.size,
    }))
    .sort((a, b) => b.requests - a.requests || a.sender.localeCompare(b.sender));
}

/**
 * When each hour or UTC day of the last `count` starts (all of them for null), oldest first, with the one in progress.
 * Leaves out what the table's bounds don't reach: the ones it had not started by `max`, and a partly covered first one
 * of a limited range. All of them start with the one the data starts in.
 */
export function coveredStarts(
  grain: 'hour' | 'day',
  count: number | null,
  bounds: { min: number; max: number },
  nowMs: number = Date.now()
): number[] {
  const size = GRAIN_SECONDS[grain];
  const current = completeBucketEnd(grain, nowMs);
  const first =
    count === null
      ? Math.floor(bounds.min / size) * size
      : Math.max(Math.ceil(bounds.min / size) * size, current - (count - 1) * size);
  const starts: number[] = [];
  for (let start = first; start <= current && start < bounds.max; start += size) starts.push(start);
  return starts;
}
