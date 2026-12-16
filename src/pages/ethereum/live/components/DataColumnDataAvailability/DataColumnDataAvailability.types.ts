export interface DataColumnFirstSeenPoint {
  /**
   * Data column ID (0-127)
   */
  columnId: number;
  /**
   * Time in milliseconds when this column was first seen
   */
  time: number;
  /**
   * Color for visualization
   */
  color?: string;
}

export interface DataColumnDataAvailabilityProps {
  /**
   * Number of blobs in this slot (0-72)
   * Determines the number of rows in the heatmap
   */
  blobCount: number;
  /** Blobs in the block, or null while unknown; separates "No blobs" from missing column data */
  blockBlobCount?: number | null;
  /**
   * First seen data points for each data column (128 columns total)
   * Each point represents when a specific column was first seen
   * This data is replicated across all blob rows in the visualization
   */
  firstSeenData?: DataColumnFirstSeenPoint[];
  /**
   * When the slot's blob data must be available, in ms from slot start (getSlotDeadlines
   * dataAvailabilityMs). Columns seen before it count as on time, and it tops the color scale.
   */
  deadlineMs: number;
  /**
   * Optional className for styling
   */
  className?: string;
}
