/** A share (0 to 1) as a percent to one decimal; null when missing */
export const sharePercent = (value: number | undefined): number | null =>
  value === undefined ? null : Number((value * 100).toFixed(1));

/**
 * The most a block's transactions could speed up on unlimited cores when its largest transaction runs alone: one
 * over that transaction's share of the block's gas. Null for a share of zero or missing.
 */
export const speedupCeiling = (criticalPathShare: number | undefined): number | null =>
  criticalPathShare ? Number((1 / criticalPathShare).toFixed(1)) : null;
