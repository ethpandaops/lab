import type {
  FctBlockFirstSeenAtEpochStart,
  FctBlockFirstSeenBySlotInEpochDaily,
  FctBlockFirstSeenHistogramBySlotInEpochDaily,
  FctBlockImportBySlotInEpochDaily,
  FctBlockPayloadFirstSeenHistogramByBuilderDaily,
  FctSlotPayloadOutcome,
  FctSlotPayloadOutcomeByClientDaily,
  FctSlotPayloadOutcomeByClientEntityDaily,
  FctSlotPayloadOutcomeByEntityDaily,
  FctSlotPayloadOutcomeBySlotInEpochDaily,
} from '@/api/types.gen';
import { toUtcDate } from '@/utils/time';

/** Slot positions the page compares: slot 0 starts the epoch, slot 1 decides on a late slot 0, slots 2–31 are the baseline */
export type SlotGroup = '0' | '1' | '2-31';

/** Outcome counts of a set of scheduled proposals */
export interface OutcomeCounts {
  slots: number;
  blocks: number;
  orphaned: number;
  missed: number;
  full: number;
  empty: number;
  unknown: number;
}

const NO_OUTCOMES: OutcomeCounts = {
  slots: 0,
  blocks: 0,
  orphaned: 0,
  missed: 0,
  full: 0,
  empty: 0,
  unknown: 0,
};

/** Minimum blocks behind a share or median before the page shows it */
export const MIN_SAMPLE = 20;

/** The slot group of a zero-based slot offset within the epoch */
function slotGroupOf(slotInEpoch: number): SlotGroup {
  return slotInEpoch === 0 ? '0' : slotInEpoch === 1 ? '1' : '2-31';
}

function add(a: OutcomeCounts, b: OutcomeCounts): OutcomeCounts {
  return {
    slots: a.slots + b.slots,
    blocks: a.blocks + b.blocks,
    orphaned: a.orphaned + b.orphaned,
    missed: a.missed + b.missed,
    full: a.full + b.full,
    empty: a.empty + b.empty,
    unknown: a.unknown + b.unknown,
  };
}

/** A row of any outcome rollup: every rollup counts the same outcomes under its own keys */
export type OutcomeRow = FctSlotPayloadOutcomeBySlotInEpochDaily &
  FctSlotPayloadOutcomeByEntityDaily &
  FctSlotPayloadOutcomeByClientDaily &
  FctSlotPayloadOutcomeByClientEntityDaily;

/** A side of the Gloas fork */
export type ForkSide = 'before' | 'since';

/** The fork day, whose rollup rows mix both sides, with its slots counted one by one on the side they fall */
export interface ForkDay {
  day: string;
  before: OutcomeRow[];
  since: OutcomeRow[];
}

/** Who proposed a slot, for the rollups keyed by operator and client */
export interface SlotProposer {
  operator?: string;
  client?: string;
  clientSource?: string;
}

/** Each slot's newest row, as a table keeps a slot's older versions until ClickHouse merges them away */
export function newestBySlot<T extends { slot?: number; updated_date_time?: number }>(rows: T[]): Map<number, T> {
  const newest = new Map<number, T>();
  for (const row of rows) {
    if (row.slot === undefined) continue;
    const prior = newest.get(row.slot);
    if (!prior || (row.updated_date_time ?? 0) >= (prior.updated_date_time ?? 0)) newest.set(row.slot, row);
  }
  return newest;
}

/** Splits the fork day's slots at the fork (Unix seconds), each slot as a rollup row of its own */
export function splitForkDay(
  day: string,
  forkTime: number,
  slots: FctSlotPayloadOutcome[],
  proposerOf: (slot: number) => SlotProposer
): ForkDay {
  const split: ForkDay = { day, before: [], since: [] };
  for (const s of slots) {
    const canonical = s.proposal_status === 'canonical';
    const proposer = proposerOf(s.slot ?? -1);
    const slotInEpoch = s.slot_in_epoch ?? 0;
    split[(s.slot_start_date_time ?? 0) >= forkTime ? 'since' : 'before'].push({
      day_start_date: day,
      slot_in_epoch: slotInEpoch,
      slot_in_epoch_group: slotGroupOf(slotInEpoch),
      organisation: proposer.operator ?? 'unknown',
      operator_organisation: proposer.operator ?? 'unknown',
      consensus_client: proposer.client ?? 'unknown',
      client_source: proposer.clientSource ?? 'none',
      slot_count: 1,
      block_count: Number(canonical),
      orphaned_block_count: Number(s.proposal_status === 'orphaned'),
      missed_slot_count: Number(s.proposal_status === 'missed'),
      full_payload_count: Number(canonical && s.payload_outcome === 'full'),
      empty_payload_count: Number(canonical && s.payload_outcome === 'empty'),
      unknown_payload_count: Number(canonical && s.payload_outcome === 'unknown'),
    });
  }
  return split;
}

/** The rows on one side of the fork: whole days from the rollup, and the fork day from its own slots */
export function onSide(rows: OutcomeRow[], fork: ForkDay | undefined, side: ForkSide): OutcomeRow[] {
  if (!fork) return rows;
  return [...rows.filter(r => isWholeDayOnSide(r.day_start_date ?? '', fork.day, side)), ...fork[side]];
}

/** Whether a day lies wholly on a side of the fork; every day does without a fork day */
export function isWholeDayOnSide(day: string, forkDay: string | undefined, side: ForkSide): boolean {
  if (!forkDay) return true;
  return side === 'since' ? day > forkDay : day < forkDay;
}

/** The outcome counts of one row of an outcome rollup */
function rowCounts(row: OutcomeRow): OutcomeCounts {
  return {
    slots: row.slot_count ?? 0,
    blocks: row.block_count ?? 0,
    orphaned: row.orphaned_block_count ?? 0,
    missed: row.missed_slot_count ?? 0,
    full: row.full_payload_count ?? 0,
    empty: row.empty_payload_count ?? 0,
    unknown: row.unknown_payload_count ?? 0,
  };
}

/** Proposals that failed after a block was published: orphaned, or canonical with an empty payload */
export function failures(c: OutcomeCounts): number {
  return c.orphaned + c.empty;
}

/** An outcome the share charts can draw */
export interface OutcomeView {
  value: 'orphaned' | 'empty' | 'failed' | 'missed';
  label: string;
  count: (counts: OutcomeCounts) => number;
}

/** The outcomes the share charts can draw; "Both" follows the two it adds up */
export const OUTCOME_VIEWS: OutcomeView[] = [
  { value: 'orphaned', label: 'Orphaned', count: c => c.orphaned },
  { value: 'empty', label: 'Empty', count: c => c.empty },
  { value: 'failed', label: 'Both', count: failures },
  { value: 'missed', label: 'Missed', count: c => c.missed },
];

/** Sums the rows whose slot position matches the group */
export function sumGroup(rows: OutcomeRow[], group: SlotGroup): OutcomeCounts {
  return rows
    .filter(r => slotGroupOf(r.slot_in_epoch ?? 0) === group)
    .reduce((acc, r) => add(acc, rowCounts(r)), NO_OUTCOMES);
}

/** Outcome counts at each of the 32 slot positions over the given rows */
export function sumByPosition(rows: OutcomeRow[]): OutcomeCounts[] {
  const positions = Array.from({ length: 32 }, () => NO_OUTCOMES);
  for (const r of rows) {
    const i = r.slot_in_epoch ?? 0;
    if (i < 32) positions[i] = add(positions[i] ?? NO_OUTCOMES, rowCounts(r));
  }
  return positions;
}

/** One day's slot 0 and slots 2–31 counts, for the trend chart */
export interface DayPoint {
  day: string;
  slot0: OutcomeCounts;
  rest: OutcomeCounts;
}

/** Per-day slot 0 and slots 2–31 counts, oldest first */
export function dailyPoints(rows: OutcomeRow[]): DayPoint[] {
  const days = new Map<string, DayPoint>();
  for (const r of rows) {
    const day = r.day_start_date ?? '';
    const group = slotGroupOf(r.slot_in_epoch ?? 0);
    if (group === '1') continue;
    const point = days.get(day) ?? { day, slot0: NO_OUTCOMES, rest: NO_OUTCOMES };
    if (group === '0') point.slot0 = add(point.slot0, rowCounts(r));
    else point.rest = add(point.rest, rowCounts(r));
    days.set(day, point);
  }
  return [...days.values()].sort((a, b) => a.day.localeCompare(b.day));
}

/** One operator's slot-0 counts per day */
export function operatorSlot0ByDay(rows: OutcomeRow[], operator: string): Map<string, OutcomeCounts> {
  const days = new Map<string, OutcomeCounts>();
  for (const r of rows) {
    if (r.slot_in_epoch_group !== '0' || r.operator_organisation !== operator) continue;
    const day = r.day_start_date ?? '';
    days.set(day, add(days.get(day) ?? NO_OUTCOMES, rowCounts(r)));
  }
  return days;
}

/** An operator's slot 0 and slots 2–31 counts */
export interface OperatorOutcomes {
  operator: string;
  slot0: OutcomeCounts;
  rest: OutcomeCounts;
}

/** Operators with their slot 0 and slots 2–31 counts, the most orphaned slot-0 blocks first */
export function operatorOutcomes(rows: OutcomeRow[]): OperatorOutcomes[] {
  const operators = new Map<string, OperatorOutcomes>();
  for (const r of rows) {
    if (r.slot_in_epoch_group === '1') continue;
    const operator = r.operator_organisation ?? 'unknown';
    const entry = operators.get(operator) ?? { operator, slot0: NO_OUTCOMES, rest: NO_OUTCOMES };
    if (r.slot_in_epoch_group === '0') entry.slot0 = add(entry.slot0, rowCounts(r));
    else entry.rest = add(entry.rest, rowCounts(r));
    operators.set(operator, entry);
  }
  return [...operators.values()].sort(
    (a, b) =>
      b.slot0.orphaned - a.slot0.orphaned || b.slot0.slots - a.slot0.slots || a.operator.localeCompare(b.operator)
  );
}

/** The attributed operator with the most orphaned slot-0 blocks, if one has any */
export function topOrphanOperator(operators: OperatorOutcomes[]): OperatorOutcomes | undefined {
  return operators.find(o => o.operator !== 'unknown' && o.slot0.orphaned > 0);
}

/** Counts with an operator's proposals taken out */
export function without(total: OutcomeCounts, part: OutcomeCounts): OutcomeCounts {
  return {
    slots: total.slots - part.slots,
    blocks: total.blocks - part.blocks,
    orphaned: total.orphaned - part.orphaned,
    missed: total.missed - part.missed,
    full: total.full - part.full,
    empty: total.empty - part.empty,
    unknown: total.unknown - part.unknown,
  };
}

/** First-seen times of one slot group over the window */
export interface FirstSeenSummary {
  canonical: number;
  orphaned: number;
  /** Canonical and orphaned blocks first seen after the attestation deadline of their day */
  canonicalLate: number;
  orphanedLate: number;
}

/**
 * Sums first-seen counts for a slot group. A day counts blocks after 3 s from `firstGloasDay`, the first UTC day wholly
 * after the fork, and after 4 s before it, the attestation deadline of each fork. The fork day keeps 4 s: it is late
 * under either deadline, and the day starts before the fork.
 */
export function firstSeenSummary(
  rows: FctBlockFirstSeenBySlotInEpochDaily[],
  group: SlotGroup,
  firstGloasDay: string | undefined
): FirstSeenSummary {
  const summary: FirstSeenSummary = { canonical: 0, orphaned: 0, canonicalLate: 0, orphanedLate: 0 };
  for (const r of rows) {
    if (r.slot_in_epoch_group !== group) continue;
    const afterGloas = firstGloasDay !== undefined && (r.day_start_date ?? '') >= firstGloasDay;
    const late = (afterGloas ? r.after_3s_block_count : r.after_4s_block_count) ?? 0;
    const blocks = r.block_count ?? 0;
    if (r.proposal_status === 'orphaned') {
      summary.orphaned += blocks;
      summary.orphanedLate += late;
    } else {
      summary.canonical += blocks;
      summary.canonicalLate += late;
    }
  }
  return summary;
}

/** Per-day median first-seen time of canonical blocks for a slot group, in ms, keyed by day */
export function dailyFirstSeenMedians(
  rows: FctBlockFirstSeenBySlotInEpochDaily[],
  group: SlotGroup
): Map<string, { median: number; blocks: number }> {
  const out = new Map<string, { median: number; blocks: number }>();
  for (const r of rows) {
    if (r.slot_in_epoch_group !== group || r.proposal_status !== 'canonical') continue;
    if (r.first_seen_p50_ms == null || !r.block_count) continue;
    out.set(r.day_start_date ?? '', { median: r.first_seen_p50_ms, blocks: r.block_count });
  }
  return out;
}

/** Where a proposal's client comes from: its own graffiti, the proposer's earlier graffiti, or nowhere */
export type ClientSource = 'graffiti' | 'inferred' | 'none';

/** A client's slot 0 and slots 2–31 counts */
export interface ClientOutcomes {
  /** `unknown` for proposals whose client no graffiti names */
  client: string;
  slot0: OutcomeCounts;
  rest: OutcomeCounts;
}

/** Clients with their counts, most slot-0 failures first, and the proposals without a client last */
export function clientOutcomes(rows: OutcomeRow[]): ClientOutcomes[] {
  const clients = new Map<string, ClientOutcomes>();
  for (const r of rows) {
    if (r.slot_in_epoch_group === '1') continue;
    const client = r.consensus_client ?? 'unknown';
    const entry = clients.get(client) ?? { client, slot0: NO_OUTCOMES, rest: NO_OUTCOMES };
    if (r.slot_in_epoch_group === '0') entry.slot0 = add(entry.slot0, rowCounts(r));
    else entry.rest = add(entry.rest, rowCounts(r));
    clients.set(client, entry);
  }
  return [...clients.values()]
    .filter(c => c.slot0.slots > 0)
    .sort(
      (a, b) =>
        Number(a.client === 'unknown') - Number(b.client === 'unknown') ||
        failures(b.slot0) - failures(a.slot0) ||
        b.slot0.slots - a.slot0.slots
    );
}

/** Orphaned or empty slot-0 proposals by client source */
export function slot0FailuresBySource(rows: OutcomeRow[]): Record<ClientSource, number> {
  const out: Record<ClientSource, number> = { graffiti: 0, inferred: 0, none: 0 };
  for (const r of rows) {
    if (r.slot_in_epoch_group !== '0') continue;
    const source = (r.client_source ?? 'none') as ClientSource;
    out[source] = (out[source] ?? 0) + failures(rowCounts(r));
  }
  return out;
}

/** A client's operator with the most slot-0 failures, with that operator's own counts under the client */
export interface ClientTopOperator {
  operator: string;
  slot0: OutcomeCounts;
  rest: OutcomeCounts;
}

/** Per client, the attributed operator with the most slot-0 failures, when it has any */
export function topOperatorByClient(rows: OutcomeRow[]): Map<string, ClientTopOperator> {
  const pairs = new Map<string, ClientTopOperator & { client: string }>();
  for (const r of rows) {
    const operator = r.operator_organisation ?? 'unknown';
    if (operator === 'unknown' || r.slot_in_epoch_group === '1') continue;
    const client = r.consensus_client ?? 'unknown';
    const key = `${client}\u0000${operator}`;
    const pair = pairs.get(key) ?? { client, operator, slot0: NO_OUTCOMES, rest: NO_OUTCOMES };
    if (r.slot_in_epoch_group === '0') pair.slot0 = add(pair.slot0, rowCounts(r));
    else pair.rest = add(pair.rest, rowCounts(r));
    pairs.set(key, pair);
  }
  const top = new Map<string, ClientTopOperator>();
  for (const { client, ...pair } of pairs.values()) {
    const best = top.get(client);
    if (failures(pair.slot0) > 0 && (!best || failures(pair.slot0) > failures(best.slot0))) top.set(client, pair);
  }
  return top;
}

/** Daily medians averaged over days, each weighted by its sample count; `ms` is null without samples */
export interface TimingValue {
  ms: number | null;
  n: number;
}

const SLOT_GROUPS: SlotGroup[] = ['0', '1', '2-31'];

function averageOfMedians<T>(
  rows: T[],
  median: (row: T) => number | null | undefined,
  count: (row: T) => number | undefined
): TimingValue {
  let n = 0;
  let sum = 0;
  for (const r of rows) {
    const m = median(r);
    const c = count(r) ?? 0;
    if (m == null || c <= 0) continue;
    n += c;
    sum += m * c;
  }
  return { ms: n > 0 ? Math.round(sum / n) : null, n };
}

/** One stage of a block's path from proposal to head, measured at each slot group */
export interface TimingStage {
  id:
    | 'first-seen'
    | 'payload-seen'
    | 'payload-seen-p90'
    | 'block-to-head'
    | 'arrival-to-new-payload'
    | 'new-payload'
    | 'new-payload-to-head';
  byGroup: Record<SlotGroup, TimingValue>;
}

interface GroupedRow {
  slot_in_epoch_group?: string;
  day_start_date?: string;
}

function byGroup<T extends GroupedRow>(
  rows: T[],
  include: (day: string) => boolean,
  median: (row: T) => number | null | undefined,
  count: (row: T) => number | undefined
): Record<SlotGroup, TimingValue> {
  const kept = rows.filter(r => include(r.day_start_date ?? ''));
  return Object.fromEntries(
    SLOT_GROUPS.map(g => [
      g,
      averageOfMedians(
        kept.filter(r => r.slot_in_epoch_group === g),
        median,
        count
      ),
    ])
  ) as Record<SlotGroup, TimingValue>;
}

/** When the `q` share of external builders' payloads that made it on chain had reached beacon nodes, at each slot group */
function payloadQuantile(
  rows: FctBlockPayloadFirstSeenHistogramByBuilderDaily[],
  include: (day: string) => boolean,
  q: number
): Record<SlotGroup, TimingValue> {
  const delivered = rows.filter(r => !r.is_self_build && r.is_seen && r.payload_outcome === 'full');
  return Object.fromEntries(
    SLOT_GROUPS.map(group => {
      const counts = arrivalCounts(delivered, group, include);
      const ms = arrivalQuantile(counts, q);
      return [group, { ms: ms === null ? null : Math.round(ms), n: countOf(counts) }];
    })
  ) as Record<SlotGroup, TimingValue>;
}

/**
 * Timing stages of canonical blocks at each slot group over the included days, in the order a block passes them. Import
 * rows of every receiving client are pooled, each day's median weighted by its observations. Payload times are quantiles
 * of every external builder's payload that made it on chain.
 */
export function timingStages(
  firstSeen: FctBlockFirstSeenBySlotInEpochDaily[],
  imports: FctBlockImportBySlotInEpochDaily[],
  payloads: FctBlockPayloadFirstSeenHistogramByBuilderDaily[],
  include: (day: string) => boolean = () => true
): TimingStage[] {
  return [
    {
      id: 'first-seen',
      byGroup: byGroup(
        firstSeen.filter(r => r.proposal_status === 'canonical'),
        include,
        r => r.first_seen_p50_ms,
        r => r.block_count
      ),
    },
    {
      id: 'block-to-head',
      byGroup: byGroup(
        imports,
        include,
        r => r.block_to_head_p50_ms,
        r => r.observation_count
      ),
    },
    {
      id: 'arrival-to-new-payload',
      byGroup: byGroup(
        imports,
        include,
        r => r.arrival_to_new_payload_p50_ms,
        r => r.split_observation_count
      ),
    },
    {
      id: 'new-payload',
      byGroup: byGroup(
        imports,
        include,
        r => r.new_payload_p50_ms,
        r => r.new_payload_observation_count
      ),
    },
    {
      id: 'new-payload-to-head',
      byGroup: byGroup(
        imports,
        include,
        r => r.new_payload_to_head_p50_ms,
        r => r.split_observation_count
      ),
    },
    {
      id: 'payload-seen',
      byGroup: payloadQuantile(payloads, include, 0.5),
    },
    {
      id: 'payload-seen-p90',
      byGroup: payloadQuantile(payloads, include, 0.9),
    },
  ];
}

/** Block to head on one receiving consensus client, at slot 0 and slots 2–31 */
export interface ClientImport {
  client: string;
  slot0: TimingValue;
  rest: TimingValue;
}

/** Block to head per receiving client over the included days, the clients with the most observations first */
export function importByClient(
  imports: FctBlockImportBySlotInEpochDaily[],
  include: (day: string) => boolean = () => true
): ClientImport[] {
  const clients = [...new Set(imports.map(r => r.consensus_client ?? ''))].filter(Boolean);
  return clients
    .map(client => {
      const groups = byGroup(
        imports.filter(r => r.consensus_client === client),
        include,
        r => r.block_to_head_p50_ms,
        r => r.observation_count
      );
      return { client, slot0: groups['0'], rest: groups['2-31'] };
    })
    .filter(c => c.slot0.n > 0 || c.rest.n > 0)
    .sort((a, b) => b.rest.n - a.rest.n);
}

/** Milliseconds one bucket of an arrival histogram covers */
const ARRIVAL_BUCKET_MS = 100;

/** The last bucket, which holds every later arrival */
const LAST_ARRIVAL_BUCKET_MS = 12_000;

/** The histogram bucket a time falls in */
const arrivalBucket = (ms: number): number =>
  Math.min(Math.floor(ms / ARRIVAL_BUCKET_MS) * ARRIVAL_BUCKET_MS, LAST_ARRIVAL_BUCKET_MS);

/** Blocks by the lower edge of their arrival bucket, in milliseconds */
export type ArrivalCounts = Map<number, number>;

const countOf = (counts: ArrivalCounts): number => [...counts.values()].reduce((a, b) => a + b, 0);

/** Blocks or payloads of a slot group by when they reached beacon nodes, over the included days */
export function arrivalCounts(
  rows: (FctBlockFirstSeenHistogramBySlotInEpochDaily | FctBlockPayloadFirstSeenHistogramByBuilderDaily)[],
  group: SlotGroup,
  include: (day: string) => boolean = () => true
): ArrivalCounts {
  const counts: ArrivalCounts = new Map();
  for (const r of rows) {
    if (r.slot_in_epoch_group !== group || !include(r.day_start_date ?? '')) continue;
    const bucket = r.bucket_lower_ms ?? 0;
    counts.set(bucket, (counts.get(bucket) ?? 0) + (r.block_count ?? 0));
  }
  return counts;
}

/**
 * The percent of blocks that had arrived by each bucket edge up to `endMs`, as [seconds, percent] points. `total`
 * defaults to the blocks counted; pass more when some never arrived. Empty without blocks.
 */
export function arrivedBy(counts: ArrivalCounts, endMs: number, total = countOf(counts)): [number, number][] {
  if (total <= 0) return [];
  const points: [number, number][] = [[0, 0]];
  let arrived = 0;
  for (let from = 0; from < endMs; from += ARRIVAL_BUCKET_MS) {
    arrived += counts.get(from) ?? 0;
    points.push([(from + ARRIVAL_BUCKET_MS) / 1000, (arrived / total) * 100]);
  }
  return points;
}

/** The `q` quantile in milliseconds, taking arrivals as spread evenly over their bucket; null without any */
function arrivalQuantile(counts: ArrivalCounts, q: number): number | null {
  const target = q * countOf(counts);
  let seen = 0;
  for (const [bucket, count] of [...counts].sort((a, b) => a[0] - b[0])) {
    if (count > 0 && seen + count >= target) return bucket + ((target - seen) / count) * ARRIVAL_BUCKET_MS;
    seen += count;
  }
  return null;
}

/** One day's 10th and 90th percentile slot-0 arrival, in milliseconds */
export interface ArrivalBand {
  day: string;
  p10: number | null;
  p90: number | null;
}

/** When slot-0 blocks other than `own` arrived, day by day: the day's histogram with those blocks taken out */
export function arrivalBandWithout(
  rows: FctBlockFirstSeenHistogramBySlotInEpochDaily[],
  own: FctBlockFirstSeenAtEpochStart[],
  days: string[]
): ArrivalBand[] {
  const byDay = new Map<string, ArrivalCounts>();
  const move = (day: string, bucket: number, by: number): void => {
    const counts = byDay.get(day) ?? new Map<number, number>();
    counts.set(bucket, Math.max(0, (counts.get(bucket) ?? 0) + by));
    byDay.set(day, counts);
  };
  for (const r of rows) {
    if (r.slot_in_epoch_group === '0') move(r.day_start_date ?? '', r.bucket_lower_ms ?? 0, r.block_count ?? 0);
  }
  for (const block of own) {
    move(toUtcDate(block.slot_start_date_time ?? 0), arrivalBucket(block.first_seen_p50_ms ?? 0), -1);
  }
  return days.map(day => {
    const counts = byDay.get(day) ?? new Map<number, number>();
    if (countOf(counts) < MIN_SAMPLE) return { day, p10: null, p90: null };
    return { day, p10: arrivalQuantile(counts, 0.1), p90: arrivalQuantile(counts, 0.9) };
  });
}

/** "2.3%", or "<0.1%" for a small non-zero share; undefined without a denominator */
export function formatRate(num: number, den: number): string | undefined {
  if (den <= 0) return undefined;
  const p = (num / den) * 100;
  if (p > 0 && p < 0.05) return '<0.1%';
  return `${p < 1 && p > 0 ? p.toFixed(2) : p.toFixed(1)}%`;
}

/** "5.9×" for how many times as often a happens as b; undefined when there is nothing to compare */
export function formatRatio(a: number, b: number): string | undefined {
  if (!Number.isFinite(a) || !Number.isFinite(b) || (a <= 0 && b <= 0)) return undefined;
  if (b <= 0 || a / b >= 100) return '>100×';
  const r = a / b;
  return `${r.toFixed(r >= 10 ? 0 : 1)}×`;
}

/** Axis labels for shares in percent, with enough decimals to tell the ticks of a chart under 1% apart */
export function shareAxisFormatter(series: { data: (number | null)[] }[]): (value: number) => string {
  const max = Math.max(0, ...series.flatMap(s => s.data.map(v => v ?? 0)));
  return value => `${value.toFixed(max < 1 ? 2 : 1)}%`;
}
