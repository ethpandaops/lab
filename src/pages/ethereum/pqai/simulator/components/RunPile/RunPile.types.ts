export interface RunPileProps {
  /** Holders each run needed */
  needed: Array<number | null>;
  runs: number;
  /** Columns to draw, shared by the scenarios on screen so piles don't jump */
  columns: Array<number | null>;
  today: number | null;
  pinned?: number | null;
  /** Reads as "Stop finality" in the buttons' names */
  power: string;
  selected: number | null | undefined;
  onSelect: (holders: number | null | undefined) => void;
}
