export interface RunPileProps {
  /** Holders each run needed */
  needed: Array<number | null>;
  runs: number;
  /** Columns to draw, shared by the scenarios on screen so piles don't jump */
  columns: Array<number | null>;
  today: number | null;
  pinned?: number | null;
  /** What that many holders can do, such as "Stop finality" */
  power: string;
}
