import type {
  DimBuilder,
  FctBlockPayloadFirstSeenHistogramByBuilderDaily,
  FctBlockProposalByEntityDaily,
  FctBlockProposerByEntity,
  FctBuilderPerformanceDaily,
  FctBuilderPerformanceHourly,
} from '@/api/types.gen';
import { epochToTimestamp } from '@/utils/beacon';
import { truncateAddress } from '@/utils/ethereum';
import { rowBucket } from '@/utils/glamsterdam';
import { toUtcDate } from '@/utils/time';

/** Wei as ETH, exact to the gwei; the API sends UInt128 amounts as decimal strings */
export function weiToEth(wei: string | undefined): number {
  if (!wei) return 0;
  return Number(BigInt(wei) / 1_000_000_000n) / 1e9;
}

const SELF_BUILT = 'Self-built';
const OTHER_BUILDERS = 'Other builders';
const OTHER_OPERATORS = 'Other operators';

/**
 * Who built a block. Builders sharing an execution address are one operator, keyed by the address and named by
 * `dim_builder`; a builder index `dim_builder` doesn't know is its own operator, named by its index.
 */
export interface BuilderOperator {
  key: string;
  name: string;
  /** The execution address; null for an index `dim_builder` doesn't know */
  address: string | null;
}

/** A builder's record for a day, or for an hour around a fork */
export type BuilderRecord = FctBuilderPerformanceDaily | FctBuilderPerformanceHourly;

/**
 * Whether builders won any of the blocks. The genesis block of a network that starts on Glamsterdam holds an empty bid
 * from builder 0, with no value, payment or payload, which isn't a builder's.
 */
export const hasBuilderBlocks = (rows: BuilderRecord[]): boolean =>
  rows.some(
    row =>
      !row.is_self_build &&
      ((row.delivered_count ?? 0) > 0 || weiToEth(row.value) > 0 || weiToEth(row.execution_payment) > 0)
  );

/** The operator that built a record's blocks, or null for the proposers' self-builds */
export type OperatorOf = (
  row: Pick<BuilderRecord, 'builder_index' | 'is_self_build'> & {
    day_start_date?: string;
    hour_start_date_time?: number;
  }
) => BuilderOperator | null;

const builderNamed = (index: number): string => `Builder ${index}`;

/** Labels the page already uses for something else; `extra_data` is self-declared, so a builder can claim one */
const isReserved = (label: string): boolean =>
  label === SELF_BUILT || label === OTHER_BUILDERS || label === OTHER_OPERATORS || /^Builder \d+/.test(label);

/**
 * Maps each record to its operator. The registry reuses an exited builder's index, so a record's day takes the
 * builder at its index with the latest deposit at or before that day, or the day of its hour; a day before every deposit `dim_builder` has
 * for the index belongs to an earlier registration it doesn't have. An unlabelled operator shows its shortened
 * address, and a label that another operator or the page itself also uses gets the address after it.
 */
export function operatorsOf(builders: DimBuilder[], genesisTime: number): OperatorOf {
  const named = new Map<string, string>();
  for (const b of builders) {
    const address = (b.execution_address ?? '').toLowerCase();
    if (!address || b.builder_index == null) continue;
    const operator = b.operator ?? '';
    named.set(address, !operator || operator.toLowerCase() === address ? truncateAddress(address) : operator);
  }
  const labelCount = new Map<string, number>();
  for (const label of named.values()) labelCount.set(label, (labelCount.get(label) ?? 0) + 1);
  const operators = new Map<string, BuilderOperator>(
    [...named].map(([address, label]) => [
      address,
      {
        key: address,
        name: (labelCount.get(label) ?? 0) > 1 || isReserved(label) ? `${label} (${truncateAddress(address)})` : label,
        address,
      },
    ])
  );

  const byIndex = new Map<number, { epoch: number; from: string; operator: BuilderOperator }[]>();
  for (const b of builders) {
    const operator = operators.get((b.execution_address ?? '').toLowerCase());
    if (b.builder_index == null || !operator) continue;
    const epoch = b.deposit_epoch ?? 0;
    const from = toUtcDate(epochToTimestamp(epoch, genesisTime));
    byIndex.set(b.builder_index, [...(byIndex.get(b.builder_index) ?? []), { epoch, from, operator }]);
  }
  for (const tenures of byIndex.values()) tenures.sort((a, b) => b.epoch - a.epoch);

  return row => {
    if (row.is_self_build || row.builder_index == null) return null;
    const index = row.builder_index;
    const tenures = byIndex.get(index);
    const known = tenures?.find(t => t.from <= rowBucket(row))?.operator;
    if (known) return known;
    return {
      key: `index:${index}`,
      name: tenures ? `${builderNamed(index)} (earlier registration)` : builderNamed(index),
      address: null,
    };
  };
}

/** One operator's record over a range; `operator` is null for the proposers' self-builds */
export interface BuilderLedgerRow {
  operator: BuilderOperator | null;
  /** The operator's builder indexes with a block in the range, lowest first */
  builderIndexes: number[];
  blocks: number;
  /** Share of every canonical block with a winning bid in the range */
  share: number;
  /** Won blocks whose payload never made it on chain, EIP-7732's Empty */
  emptySlots: number;
  unpaid: number;
  paidEth: number;
  /** Trusted payments the builder promised outside the protocol, which the chain does not enforce */
  trustedPaymentEth: number;
  /** Slots from bid to payment, averaged over every paid bid; null without one */
  avgDelaySlots: number | null;
  maxDelaySlots: number | null;
}

/** Each operator's blocks, payloads and payments over the rows' days or hours, the most blocks first, self-builds last */
export function builderLedger(rows: BuilderRecord[], operatorOf: OperatorOf): BuilderLedgerRow[] {
  const byOperator = new Map<
    string | null,
    BuilderLedgerRow & { indexes: Set<number>; delaySum: number; delayCount: number }
  >();
  let total = 0;
  for (const row of rows) {
    const operator = operatorOf(row);
    const key = operator?.key ?? null;
    const entry = byOperator.get(key) ?? {
      operator,
      builderIndexes: [],
      blocks: 0,
      share: 0,
      emptySlots: 0,
      unpaid: 0,
      paidEth: 0,
      trustedPaymentEth: 0,
      avgDelaySlots: null,
      maxDelaySlots: null,
      indexes: new Set<number>(),
      delaySum: 0,
      delayCount: 0,
    };
    const paid = row.paid_count ?? 0;
    if (operator && row.builder_index != null) entry.indexes.add(row.builder_index);
    entry.blocks += row.blocks_won ?? 0;
    entry.emptySlots += row.withheld_count ?? 0;
    entry.unpaid += row.unpaid_count ?? 0;
    entry.paidEth += weiToEth(row.paid_value);
    entry.trustedPaymentEth += weiToEth(row.execution_payment);
    if (paid && row.avg_settlement_delay_slots != null) {
      entry.delaySum += row.avg_settlement_delay_slots * paid;
      entry.delayCount += paid;
    }
    if (row.max_settlement_delay_slots != null) {
      entry.maxDelaySlots = Math.max(entry.maxDelaySlots ?? 0, row.max_settlement_delay_slots);
    }
    total += row.blocks_won ?? 0;
    byOperator.set(key, entry);
  }
  return [...byOperator.values()]
    .map(({ indexes, delaySum, delayCount, ...entry }) => ({
      ...entry,
      builderIndexes: [...indexes].sort((a, b) => a - b),
      share: total ? entry.blocks / total : 0,
      avgDelaySlots: delayCount ? delaySum / delayCount : null,
    }))
    .sort((a, b) => {
      if ((a.operator === null) !== (b.operator === null)) return a.operator === null ? 1 : -1;
      return b.blocks - a.blocks;
    });
}

export const operatorName = (operator: BuilderOperator | null): string => operator?.name ?? SELF_BUILT;

/**
 * A colour slot per operator that stays the same whatever the range: operators keyed by execution address, in the
 * order of each one's lowest builder index in `dim_builder`, so no two share a slot while the palette has enough.
 */
export function operatorSlots(builders: DimBuilder[]): Map<string, number> {
  const lowest = new Map<string, number>();
  for (const b of builders) {
    const address = (b.execution_address ?? '').toLowerCase();
    if (!address || b.builder_index == null) continue;
    lowest.set(address, Math.min(lowest.get(address) ?? Infinity, b.builder_index));
  }
  return new Map([...lowest].sort((a, b) => a[1] - b[1]).map(([address], slot) => [address, slot]));
}

/** One stacked layer of the share chart; `key` is an operator's, 'other' or null for self-builds */
export interface ShareSeries {
  name: string;
  key: string | null;
  /** The operator's place by blocks over the range, 0 for the most; null for the rest and self-builds */
  rank: number | null;
  /** Percent of the day's or hour's canonical blocks with a bid; null on one without any */
  values: (number | null)[];
}

/**
 * Each day's or hour's blocks by operator, as a percent of its blocks with a winning bid: the `top` operators with the
 * most blocks over the range first, the rest as one layer, and self-builds on top. The rest are other operators once
 * any builder has a known operator, else other builders.
 */
export function dailyShares(rows: BuilderRecord[], days: string[], operatorOf: OperatorOf, top = 6): ShareSeries[] {
  const operators = builderLedger(rows, operatorOf).flatMap(r => (r.operator ? [r.operator] : []));
  const leaders = operators.slice(0, top);
  const leaderKeys = new Set(leaders.map(o => o.key));
  const dayIndex = new Map(days.map((d, i) => [d, i]));
  const totals = days.map(() => 0);
  const layers = new Map<string | null, Omit<ShareSeries, 'key' | 'values'> & { values: number[] }>();
  leaders.forEach((o, rank) => layers.set(o.key, { name: o.name, rank, values: days.map(() => 0) }));
  layers.set('other', {
    name: operators.some(o => o.address) ? OTHER_OPERATORS : OTHER_BUILDERS,
    rank: null,
    values: days.map(() => 0),
  });
  layers.set(null, { name: SELF_BUILT, rank: null, values: days.map(() => 0) });
  for (const row of rows) {
    const i = dayIndex.get(rowBucket(row));
    if (i === undefined) continue;
    const key = operatorOf(row)?.key ?? null;
    const layer = layers.get(key === null ? null : leaderKeys.has(key) ? key : 'other');
    if (!layer) continue;
    const blocks = row.blocks_won ?? 0;
    layer.values[i] = (layer.values[i] ?? 0) + blocks;
    totals[i] = (totals[i] ?? 0) + blocks;
  }
  return [...layers.entries()]
    .filter(([key, { values }]) => key !== 'other' || values.some(v => v > 0))
    .map(([key, { values, ...layer }]) => ({
      ...layer,
      key,
      values: values.map((v, i) => (totals[i] ? Number(((v / totals[i]) * 100).toFixed(2)) : null)),
    }));
}

/**
 * Effective number of external operators each day or hour, 1 / HHI of their block shares, leaving self-builds out. Builder
 * indexes sharing an execution address count as one operator, so a builder running several indexes doesn't look
 * like several competitors.
 */
export function effectiveBuilders(rows: BuilderRecord[], days: string[], operatorOf: OperatorOf): (number | null)[] {
  const byDay = new Map<string, Map<string, number>>();
  for (const row of rows) {
    const operator = operatorOf(row);
    if (!operator) continue;
    const day = byDay.get(rowBucket(row)) ?? new Map<string, number>();
    day.set(operator.key, (day.get(operator.key) ?? 0) + (row.blocks_won ?? 0));
    byDay.set(rowBucket(row), day);
  }
  return days.map(day => {
    const blocks = [...(byDay.get(day)?.values() ?? [])];
    const total = blocks.reduce((a, b) => a + b, 0);
    if (!total) return null;
    const hhi = blocks.reduce((a, b) => a + (b / total) ** 2, 0);
    return Number((1 / hhi).toFixed(2));
  });
}

/** Self-built blocks of one operator, or of everyone the table doesn't name, and those that landed without their payload */
export interface SelfBuiltRow extends EmptyCount {
  /** The operator organisation; null for everyone else */
  operator: string | null;
}

/**
 * Self-built blocks left empty by who proposed them, the most first: the `top` operators, then everyone else.
 * `proposals` counts the operators' externally built blocks, so the rest are self-built; `total` is every self-built
 * block and every empty one over the same days.
 */
export function selfBuiltByOperator(
  proposers: FctBlockProposerByEntity[],
  proposals: FctBlockProposalByEntityDaily[],
  total: EmptyCount,
  top = 6
): SelfBuiltRow[] {
  const rows = new Map<string, SelfBuiltRow>();
  for (const p of proposers) {
    const operator = p.operator_organisation ?? 'unknown';
    const row = rows.get(operator) ?? { operator, empty: 0, blocks: 0 };
    row.empty += 1;
    rows.set(operator, row);
  }
  for (const p of proposals) {
    const row = rows.get(p.operator_organisation ?? 'unknown');
    if (row) row.blocks += (p.block_count ?? 0) - (p.mev_block_count ?? 0);
  }
  const named = [...rows.values()].sort((a, b) => b.empty - a.empty || b.blocks - a.blocks).slice(0, top);
  const rest = {
    operator: null,
    empty: Math.max(0, total.empty - named.reduce((a, r) => a + r.empty, 0)),
    blocks: Math.max(0, total.blocks - named.reduce((a, r) => a + r.blocks, 0)),
  };
  return rest.blocks > 0 ? [...named, rest] : named;
}

/** Blocks and how many of them landed without their payload */
export interface EmptyCount {
  empty: number;
  blocks: number;
}

/** The canonical blocks whose payload one sender had to publish, at slot 0 and slots 2–31 of the epoch */
export interface PayloadSender {
  /** The builder's operator, or null for proposers that built their own */
  sender: BuilderOperator | null;
  slot0: EmptyCount;
  rest: EmptyCount;
  /** Every slot of the epoch */
  all: EmptyCount;
  /** Its blocks at slot 0 whose empty payload a node still saw */
  slot0EmptySeen: number;
}

/** Every payload sender's canonical blocks over the rows' days */
export function payloadSenders(
  rows: FctBlockPayloadFirstSeenHistogramByBuilderDaily[],
  operatorOf: OperatorOf
): PayloadSender[] {
  const senders = new Map<string | null, PayloadSender>();
  for (const row of rows) {
    const sender = operatorOf(row);
    const key = sender?.key ?? null;
    const entry = senders.get(key) ?? {
      sender,
      slot0: { empty: 0, blocks: 0 },
      rest: { empty: 0, blocks: 0 },
      all: { empty: 0, blocks: 0 },
      slot0EmptySeen: 0,
    };
    senders.set(key, entry);
    const blocks = row.block_count ?? 0;
    const empty = row.payload_outcome === 'empty' ? blocks : 0;
    const group = row.slot_in_epoch_group === '0' ? entry.slot0 : row.slot_in_epoch_group === '1' ? null : entry.rest;
    for (const count of group ? [group, entry.all] : [entry.all]) {
      count.blocks += blocks;
      count.empty += empty;
    }
    if (row.slot_in_epoch_group === '0' && row.is_seen) entry.slot0EmptySeen += empty;
  }
  return [...senders.values()];
}

/** When one builder's payloads reached beacon nodes */
export interface BuilderArrivals {
  operator: BuilderOperator;
  /** Every canonical block it won, whether or not a node saw the payload */
  blocks: number;
  /** Payloads seen, by the lower edge of their arrival bucket in milliseconds */
  seen: Map<number, number>;
}

/** The `top` external builders by blocks won in the slots `include` keeps, with when their payloads arrived */
export function payloadArrivals(
  rows: FctBlockPayloadFirstSeenHistogramByBuilderDaily[],
  operatorOf: OperatorOf,
  include: (slotGroup: string) => boolean,
  top = 5
): BuilderArrivals[] {
  const builders = new Map<string, BuilderArrivals>();
  for (const row of rows) {
    const operator = operatorOf(row);
    if (!operator || !include(row.slot_in_epoch_group ?? '')) continue;
    const entry = builders.get(operator.key) ?? { operator, blocks: 0, seen: new Map<number, number>() };
    builders.set(operator.key, entry);
    const blocks = row.block_count ?? 0;
    entry.blocks += blocks;
    if (!row.is_seen) continue;
    const bucket = row.bucket_lower_ms ?? 0;
    entry.seen.set(bucket, (entry.seen.get(bucket) ?? 0) + blocks);
  }
  return [...builders.values()].sort((a, b) => b.blocks - a.blocks).slice(0, top);
}
