/** One run: each charted holder's share of the core, and the order they are drawn in, largest first */
export interface CoreLine {
  run: number;
  shares: Float32Array;
  order: number[];
}

export interface CoreLinesProps {
  lines: CoreLine[];
  /** Colour of each charted holder, by the index `shares` uses */
  colors: string[];
  restColor: string;
  /** Runs to keep at full strength while others fade, or null for all */
  picked: ReadonlySet<number> | null;
  /** Row under the pointer or keyboard */
  activeRow: number | null;
  activeColor: string;
  className: string;
}
