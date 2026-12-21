import type {
  FctBlockFirstSeenBySlotInEpochDaily,
  FctBlockImportBySlotInEpochDaily,
  FctBlockPayloadFirstSeenBySlotInEpochDaily,
  FctSlotPayloadOutcomeByClientDaily,
  FctSlotPayloadOutcomeByClientEntityDaily,
  FctSlotPayloadOutcomeByEntityDaily,
  FctSlotPayloadOutcomeBySlotInEpochDaily,
} from '@/api/types.gen';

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

/** The outcome counts of one row of an outcome rollup */
function rowCounts(
  row:
    | FctSlotPayloadOutcomeBySlotInEpochDaily
    | FctSlotPayloadOutcomeByEntityDaily
    | FctSlotPayloadOutcomeByClientDaily
    | FctSlotPayloadOutcomeByClientEntityDaily
): OutcomeCounts {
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

/** Sums the rows of the given days whose slot position matches the group */
export function sumGroup(
  rows: FctSlotPayloadOutcomeBySlotInEpochDaily[],
  group: SlotGroup,
  include: (day: string) => boolean = () => true
): OutcomeCounts {
  return rows
    .filter(r => slotGroupOf(r.slot_in_epoch ?? 0) === group && include(r.day_start_date ?? ''))
    .reduce((acc, r) => add(acc, rowCounts(r)), NO_OUTCOMES);
}

/** Outcome counts at each of the 32 slot positions over the given rows */
export function sumByPosition(rows: FctSlotPayloadOutcomeBySlotInEpochDaily[]): OutcomeCounts[] {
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
export function dailyPoints(rows: FctSlotPayloadOutcomeBySlotInEpochDaily[]): DayPoint[] {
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

/** An entity's slot 0 and slots 2–31 counts over the window */
export interface EntityOutcomes {
  organisation: string;
  operatorOrganisation: string;
  slot0: OutcomeCounts;
  rest: OutcomeCounts;
}

/** Entities (organisation and operator organisation) with their slot 0 and slots 2–31 counts, most slot-0 failures first */
export function entityOutcomes(rows: FctSlotPayloadOutcomeByEntityDaily[]): EntityOutcomes[] {
  const entities = new Map<string, EntityOutcomes>();
  for (const r of rows) {
    if (r.slot_in_epoch_group === '1') continue;
    const organisation = r.organisation ?? 'unknown';
    const operatorOrganisation = r.operator_organisation ?? 'unknown';
    const key = `${organisation}\u0000${operatorOrganisation}`;
    const entity = entities.get(key) ?? { organisation, operatorOrganisation, slot0: NO_OUTCOMES, rest: NO_OUTCOMES };
    if (r.slot_in_epoch_group === '0') entity.slot0 = add(entity.slot0, rowCounts(r));
    else entity.rest = add(entity.rest, rowCounts(r));
    entities.set(key, entity);
  }
  return [...entities.values()].sort((a, b) => failures(b.slot0) - failures(a.slot0) || b.slot0.slots - a.slot0.slots);
}

/** The named entity with the most slot-0 failures, if it has any */
export function largestFailingEntity(entities: EntityOutcomes[]): EntityOutcomes | undefined {
  const named = entities.filter(e => e.organisation !== 'unknown' || e.operatorOrganisation !== 'unknown');
  const top = named.reduce<EntityOutcomes | undefined>(
    (best, e) => (!best || failures(e.slot0) > failures(best.slot0) ? e : best),
    undefined
  );
  return top && failures(top.slot0) > 0 ? top : undefined;
}

/** Counts with an entity's proposals taken out */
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

/** A client's slot 0 and slots 2–31 counts over the window, with where its slot-0 clients came from */
export interface ClientOutcomes {
  /** `unknown` for proposals whose client no graffiti names */
  client: string;
  slot0: OutcomeCounts;
  rest: OutcomeCounts;
  /** Slot-0 proposals by client source */
  slot0Sources: Record<ClientSource, number>;
}

/** Clients with their counts, most slot-0 failures first, and the proposals without a client last */
export function clientOutcomes(rows: FctSlotPayloadOutcomeByClientDaily[]): ClientOutcomes[] {
  const clients = new Map<string, ClientOutcomes>();
  for (const r of rows) {
    if (r.slot_in_epoch_group === '1') continue;
    const client = r.consensus_client ?? 'unknown';
    const entry = clients.get(client) ?? {
      client,
      slot0: NO_OUTCOMES,
      rest: NO_OUTCOMES,
      slot0Sources: { graffiti: 0, inferred: 0, none: 0 },
    };
    if (r.slot_in_epoch_group === '0') {
      entry.slot0 = add(entry.slot0, rowCounts(r));
      const source = (r.client_source ?? 'none') as ClientSource;
      entry.slot0Sources = { ...entry.slot0Sources, [source]: (entry.slot0Sources[source] ?? 0) + (r.slot_count ?? 0) };
    } else {
      entry.rest = add(entry.rest, rowCounts(r));
    }
    clients.set(client, entry);
  }
  return [...clients.values()]
    .filter(c => c.slot0.slots > 0 || c.rest.slots > 0)
    .sort(
      (a, b) =>
        Number(a.client === 'unknown') - Number(b.client === 'unknown') ||
        failures(b.slot0) - failures(a.slot0) ||
        b.slot0.slots - a.slot0.slots
    );
}

/** Orphaned or empty slot-0 proposals by client source */
export function slot0FailuresBySource(rows: FctSlotPayloadOutcomeByClientDaily[]): Record<ClientSource, number> {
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
export function topOperatorByClient(rows: FctSlotPayloadOutcomeByClientEntityDaily[]): Map<string, ClientTopOperator> {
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

/**
 * Timing stages of canonical blocks at each slot group over the included days, in the order a block passes them. Import
 * rows of every receiving client are pooled, each day's median weighted by its observations.
 */
export function timingStages(
  firstSeen: FctBlockFirstSeenBySlotInEpochDaily[],
  imports: FctBlockImportBySlotInEpochDaily[],
  payloads: FctBlockPayloadFirstSeenBySlotInEpochDaily[],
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
      byGroup: byGroup(
        payloads,
        include,
        r => r.first_seen_p50_ms,
        r => r.payload_count
      ),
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

/** Empty payloads of external-builder blocks in a slot group over the included days, and how many nodes still saw */
export function emptyPayloads(
  payloads: FctBlockPayloadFirstSeenBySlotInEpochDaily[],
  group: SlotGroup,
  include: (day: string) => boolean = () => true
): { empty: number; seen: number } {
  return payloads
    .filter(r => r.slot_in_epoch_group === group && include(r.day_start_date ?? ''))
    .reduce(
      (acc, r) => ({ empty: acc.empty + (r.empty_payload_count ?? 0), seen: acc.seen + (r.empty_seen_count ?? 0) }),
      { empty: 0, seen: 0 }
    );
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
