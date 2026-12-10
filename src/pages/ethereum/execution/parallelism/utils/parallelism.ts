/** A share (0 to 1) as a percent to one decimal; null when missing */
export const sharePercent = (value: number | undefined): number | null =>
  value === undefined ? null : Number((value * 100).toFixed(1));
