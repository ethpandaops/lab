import type { FctBlockAccessListDaily, FctBlockAccessListHourly } from '@/api/types.gen';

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
export function itemCap(day: FctBlockAccessListDaily | FctBlockAccessListHourly | undefined): number | null {
  const used = day?.max_bal_item_limit_used;
  return day?.max_bal_items !== undefined && used !== undefined && used > 0 ? day.max_bal_items / used : null;
}

/** `items` as a percent of the day's or hour's item cap to one decimal; null without items or a cap */
export const capPercent = (items: number | undefined, cap: number | null): number | null =>
  items === undefined || !cap ? null : Number(((items / cap) * 100).toFixed(1));
