import type { FctBuilderPerformanceDaily } from '@/api/types.gen';

/** Wei as ETH, exact to the gwei; the API sends UInt128 amounts as decimal strings */
export function weiToEth(wei: string | undefined): number {
  if (!wei) return 0;
  return Number(BigInt(wei) / 1_000_000_000n) / 1e9;
}

/** One builder's record over a range; `builderIndex` is null for the proposers' self-builds */
export interface BuilderLedgerRow {
  builderIndex: number | null;
  blocks: number;
  /** Share of every canonical block with a winning bid in the range */
  share: number;
  delivered: number;
  withheld: number;
  paid: number;
  unpaid: number;
  bidEth: number;
  paidEth: number;
  unpaidEth: number;
  /** Payments promised inside the payload, which the chain does not enforce */
  trustedEth: number;
  /** Slots from bid to payment, averaged over every paid bid; null without one */
  avgDelaySlots: number | null;
  maxDelaySlots: number | null;
}

/** The API sends builder_index as a decimal string (see api-config), so it is read back as a number */
const keyOf = (row: FctBuilderPerformanceDaily): number | null =>
  row.is_self_build || row.builder_index === undefined ? null : Number(row.builder_index);

/** Each builder's blocks, payloads and payments over the rows' days, the most blocks first, self-builds last */
export function builderLedger(rows: FctBuilderPerformanceDaily[]): BuilderLedgerRow[] {
  const byBuilder = new Map<number | null, BuilderLedgerRow & { delaySum: number; delayCount: number }>();
  let total = 0;
  for (const row of rows) {
    const key = keyOf(row);
    const entry = byBuilder.get(key) ?? {
      builderIndex: key,
      blocks: 0,
      share: 0,
      delivered: 0,
      withheld: 0,
      paid: 0,
      unpaid: 0,
      bidEth: 0,
      paidEth: 0,
      unpaidEth: 0,
      trustedEth: 0,
      avgDelaySlots: null,
      maxDelaySlots: null,
      delaySum: 0,
      delayCount: 0,
    };
    const paid = row.paid_count ?? 0;
    entry.blocks += row.blocks_won ?? 0;
    entry.delivered += row.delivered_count ?? 0;
    entry.withheld += row.withheld_count ?? 0;
    entry.paid += paid;
    entry.unpaid += row.unpaid_count ?? 0;
    entry.bidEth += weiToEth(row.value);
    entry.paidEth += weiToEth(row.paid_value);
    entry.unpaidEth += weiToEth(row.unpaid_value);
    entry.trustedEth += weiToEth(row.execution_payment);
    if (paid && row.avg_settlement_delay_slots != null) {
      entry.delaySum += row.avg_settlement_delay_slots * paid;
      entry.delayCount += paid;
    }
    if (row.max_settlement_delay_slots != null) {
      entry.maxDelaySlots = Math.max(entry.maxDelaySlots ?? 0, row.max_settlement_delay_slots);
    }
    total += row.blocks_won ?? 0;
    byBuilder.set(key, entry);
  }
  return [...byBuilder.values()]
    .map(({ delaySum, delayCount, ...entry }) => ({
      ...entry,
      share: total ? entry.blocks / total : 0,
      avgDelaySlots: delayCount ? delaySum / delayCount : null,
    }))
    .sort((a, b) => {
      if ((a.builderIndex === null) !== (b.builderIndex === null)) return a.builderIndex === null ? 1 : -1;
      return b.blocks - a.blocks;
    });
}

const SELF_BUILT = 'Self-built';
const OTHER_BUILDERS = 'Other builders';

export const builderName = (index: number | null): string => (index === null ? SELF_BUILT : `Builder ${index}`);

/** One stacked layer of the daily share chart */
export interface ShareSeries {
  name: string;
  builderIndex: number | null | 'other';
  /** Percent of the day's canonical blocks with a bid; null on a day without any */
  values: (number | null)[];
}

/**
 * Each day's blocks by builder, as a percent of that day's blocks with a winning bid: the `top` builders with the
 * most blocks over the range, the rest as one layer, and self-builds on top
 */
export function dailyShares(rows: FctBuilderPerformanceDaily[], days: string[], top = 6): ShareSeries[] {
  const leaders = builderLedger(rows)
    .filter(r => r.builderIndex !== null)
    .slice(0, top)
    .map(r => r.builderIndex as number);
  const leaderSet = new Set(leaders);
  const dayIndex = new Map(days.map((d, i) => [d, i]));
  const totals = days.map(() => 0);
  const layers = new Map<number | null | 'other', number[]>();
  for (const key of [...leaders, 'other' as const, null])
    layers.set(
      key,
      days.map(() => 0)
    );
  for (const row of rows) {
    const i = dayIndex.get(row.day_start_date ?? '');
    if (i === undefined) continue;
    const key = keyOf(row);
    const layer = key === null ? null : leaderSet.has(key) ? key : 'other';
    const blocks = row.blocks_won ?? 0;
    const values = layers.get(layer) as number[];
    values[i] = (values[i] ?? 0) + blocks;
    totals[i] = (totals[i] ?? 0) + blocks;
  }
  return [...layers.entries()]
    .filter(([key, values]) => key !== 'other' || values.some(v => v > 0))
    .map(([key, values]) => ({
      name: key === 'other' ? OTHER_BUILDERS : builderName(key),
      builderIndex: key,
      values: values.map((v, i) => (totals[i] ? Number(((v / totals[i]) * 100).toFixed(2)) : null)),
    }));
}

/**
 * Effective number of external builders each day, 1 / HHI of their block shares by builder index. One builder
 * index per operator is not guaranteed, so this can overstate how many independent operators compete.
 */
export function effectiveBuilders(rows: FctBuilderPerformanceDaily[], days: string[]): (number | null)[] {
  return days.map(day => {
    const blocks = rows.filter(r => r.day_start_date === day && !r.is_self_build).map(r => r.blocks_won ?? 0);
    const total = blocks.reduce((a, b) => a + b, 0);
    if (!total) return null;
    const hhi = blocks.reduce((a, b) => a + (b / total) ** 2, 0);
    return Number((1 / hhi).toFixed(2));
  });
}
