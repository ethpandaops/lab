import type { IntBlockAccessListParallelism } from '@/api/types.gen';
import type { AccessListRow } from '@/pages/ethereum/execution/block-access-lists/types';

/** A share (0 to 1) as a percent to one decimal; null when missing */
export const sharePercent = (value: number | undefined): number | null =>
  value === undefined ? null : Number((value * 100).toFixed(1));

/**
 * The most times faster a block could run on unlimited cores, one ÷ its largest transaction's share of execution gas,
 * to one decimal; null when the share is missing or zero
 */
export const speedupCeiling = (criticalPathShare: number | undefined): number | null =>
  criticalPathShare ? Number((1 / criticalPathShare).toFixed(1)) : null;

/**
 * A day's or hour's access list item cap, the gas limit ÷ 2,000 (EIP-7928's ITEM_COST), worked back from its largest
 * access list and the share of the cap that list used; null when it has no such share
 */
export function itemCap(day: AccessListRow | undefined): number | null {
  const used = day?.max_bal_item_limit_used;
  return day?.max_bal_items !== undefined && used !== undefined && used > 0 ? day.max_bal_items / used : null;
}

/** `items` as a percent of the day's or hour's item cap to one decimal; null without items or a cap */
export const capPercent = (items: number | undefined, cap: number | null): number | null =>
  items === undefined || !cap ? null : Number(((items / cap) * 100).toFixed(1));

/** A percentage with enough decimals to tell small ones apart: "0.09%", "2.4%", "87%" */
export function formatPercent(percent: number): string {
  if (percent > 0 && percent < 0.01) return '<0.01%';
  return `${Number(percent.toFixed(percent < 1 ? 2 : percent < 10 ? 1 : 0))}%`;
}

/** "40×", "2.9×", "1.05×" */
export const formatCeiling = (times: number): string =>
  `${Number(times.toFixed(times < 1.5 ? 2 : times < 10 ? 1 : 0))}×`;

/** What the average block's access list holds over `rows`, each day or hour counting by its blocks; null without any */
export function averageList(
  rows: AccessListRow[]
): { accounts: number; slotsRead: number; slotsChanged: number; items: number; capPercent: number | null } | null {
  const blocks = rows.reduce((sum, r) => sum + (r.block_count ?? 0), 0);
  if (!blocks) return null;
  const average = (of: (row: AccessListRow) => number | null | undefined): number =>
    rows.reduce((sum, r) => sum + (of(r) ?? 0) * (r.block_count ?? 0), 0) / blocks;
  const items = average(r => r.avg_bal_items);
  const cap = average(itemCap);
  return {
    accounts: average(r => r.avg_account_count),
    slotsRead: average(r => r.avg_storage_read_count),
    slotsChanged: average(r => r.avg_storage_slot_changed_count),
    items,
    capPercent: cap ? (items / cap) * 100 : null,
  };
}

/** The average block's share of transactions that overlap an earlier one, as a percent; null without blocks */
export function averageOverlap(rows: AccessListRow[]): number | null {
  const counted = rows.filter(r => r.avg_independent_transaction_share !== undefined);
  const blocks = counted.reduce((sum, r) => sum + (r.block_count ?? 0), 0);
  if (!blocks) return null;
  const independent = counted.reduce(
    (sum, r) => sum + (r.avg_independent_transaction_share ?? 0) * (r.block_count ?? 0),
    0
  );
  return (1 - independent / blocks) * 100;
}

/** The share of transactions that overlap an earlier one from the share that don't, as a percent to one decimal */
export const overlapPercent = (independentShare: number | undefined): number | null =>
  independentShare === undefined ? null : Number(((1 - independentShare) * 100).toFixed(1));

/** A block's gas used as a percent of its limit; null without a limit */
export const fullness = (block: Pick<IntBlockAccessListParallelism, 'gas_used' | 'gas_limit'>): number | null =>
  block.gas_limit ? ((block.gas_used ?? 0) / block.gas_limit) * 100 : null;

/** The value a share `p` of the way through sorted `values` */
const quantile = (values: number[], p: number): number | undefined =>
  [...values].sort((a, b) => a - b)[Math.round(p * (values.length - 1))];

/** Fewest blocks a band needs before it shows a median */
const MIN_BAND_BLOCKS = 20;

/** How the ceiling differs with how full a block is, fullest first */
export interface FullnessBand {
  label: string;
  blocks: number;
  median: number | undefined;
  lowest: number | undefined;
}

const BANDS = [
  { label: '50% or more', from: 50, to: Infinity },
  { label: '10% to 50%', from: 10, to: 50 },
  { label: 'Under 10%', from: 0, to: 10 },
];

/** The median and 5th percentile ceiling of `blocks` by how full they are; blocks without transactions have none */
export function ceilingByFullness(blocks: IntBlockAccessListParallelism[]): FullnessBand[] {
  const points = blocks.flatMap(block => {
    const full = fullness(block);
    return full !== null && block.critical_path_share ? [{ full, ceiling: 1 / block.critical_path_share }] : [];
  });
  return BANDS.map(({ label, from, to }) => {
    const ceilings = points.filter(p => p.full >= from && p.full < to).map(p => p.ceiling);
    const enough = ceilings.length >= MIN_BAND_BLOCKS;
    return {
      label,
      blocks: ceilings.length,
      median: enough ? quantile(ceilings, 0.5) : undefined,
      lowest: enough ? quantile(ceilings, 0.05) : undefined,
    };
  });
}

/**
 * At least `count` whole numbers, and fewer than twice as many, at one fixed interval from `first` to `last`; all of
 * them when there are fewer than `count`. They are multiples of the interval, so a range that moves on by a few blocks
 * keeps the numbers it shares with the last one.
 */
export function atInterval(first: number, last: number, count: number): number[] {
  const interval = Math.max(1, Math.floor((last - first + 1) / count));
  const start = Math.ceil(first / interval) * interval;
  return Array.from({ length: Math.max(0, Math.floor((last - start) / interval) + 1) }, (_, i) => start + i * interval);
}

/**
 * Where a chart of `values` should stop so that a few far outliers don't flatten the rest: the next ten above the 99th
 * percentile when the largest value is more than twice it; undefined when nothing needs leaving out
 */
export function outlierCutoff(values: number[]): number | undefined {
  const typical = quantile(values, 0.99);
  if (typical === undefined || Math.max(...values) <= typical * 2) return undefined;
  return Math.ceil(typical / 10) * 10;
}
