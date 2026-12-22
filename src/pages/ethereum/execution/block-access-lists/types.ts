import type { FctBlockAccessListDaily, FctBlockAccessListHourly } from '@/api/types.gen';

/** A day's or an hour's access lists */
export type AccessListRow = FctBlockAccessListDaily | FctBlockAccessListHourly;

/** One chart point per bucket of the range: its axis, and a series read from each bucket's row */
export interface AccessListTimeline {
  axis: { labels: string[]; tooltipLabels?: string[] };
  series: (value: (row: AccessListRow | undefined) => number | null) => (number | null)[];
  /** Too few buckets to draw a line between */
  sparse: boolean;
}
