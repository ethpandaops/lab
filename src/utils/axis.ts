/**
 * Axis spans, per power of ten, with the tick interval ECharts picks for each when it splits an axis into its default
 * five and rounds to a nice step (1, 2, 3 or 5). Each span is a whole number of those intervals, so the ticks fall
 * evenly from the minimum to the maximum.
 */
const SPANS: readonly (readonly [span: number, interval: number])[] = [
  [4, 1],
  [5, 1],
  [6, 1],
  [7, 1],
  [8, 2],
  [10, 2],
  [12, 2],
  [15, 3],
  [18, 3],
  [20, 5],
  [25, 5],
  [30, 5],
];

const round = (value: number): number => Number(value.toPrecision(12));

/**
 * The tightest evenly ticked value axis around data from `lo` to `hi` that keeps it within the bottom `fill` of the
 * axis, so mark-line labels along the top clear it. Data spanning less than `minSpan` is drawn as if it spanned that
 * much, so noise on a flat series stays flat. The axis never passes `ceiling`. Undefined without a span to fit.
 */
export function fitAxis(
  lo: number,
  hi: number,
  fill: number,
  minSpan = 0,
  ceiling = Infinity
): { min: number; max: number } | undefined {
  const need = Math.max(hi - lo, minSpan) / fill;
  if (!Number.isFinite(lo) || !Number.isFinite(hi) || !(need > 0)) return undefined;
  for (let exponent = Math.floor(Math.log10(need / 4)) - 1; ; exponent++) {
    const scale = 10 ** exponent;
    for (const [s, i] of SPANS) {
      const span = round(s * scale);
      const interval = round(i * scale);
      const min = round(Math.floor(lo / interval) * interval);
      if (span < need || hi - min > span * fill) continue;
      const max = round(min + span);
      return max > ceiling ? { min: round(ceiling - span), max: ceiling } : { min, max };
    }
  }
}
