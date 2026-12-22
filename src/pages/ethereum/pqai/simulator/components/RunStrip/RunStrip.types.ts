export interface RunStripProps {
  /** One value per run */
  values: ArrayLike<number>;
  median: number;
  today: number | null;
  pinned?: number | null;
  /** The scale's end, shared by every strip compared */
  max: number;
  /** CSS colour of the holder, or the page's own for a total */
  color: string;
}
