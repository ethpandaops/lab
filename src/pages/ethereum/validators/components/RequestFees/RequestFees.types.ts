import type { GraphSize } from '@/pages/ethereum/validators/hooks/useGraphSize';
import type { FeeBucket, FeeLine, PerContract, RequestQueue } from '@/pages/ethereum/validators/utils/request-fees';

export interface RequestFeesProps {
  /** Days the graph covers: 1 for the last 24 hours, more for UTC days up to today, null for all there is */
  days: number | null;
}

export interface FeeGraphProps extends GraphSize {
  /** Unix seconds the time axis starts and ends at */
  from: number;
  to: number;
  /** The newest block, in unix seconds */
  end: number;
  /** Whether the axis is a clock, not a calendar */
  isDay: boolean;
  /** The fee block by block, or the highest per bucket */
  data: { lines: PerContract<FeeLine> } | { buckets: FeeBucket[] };
  /** When the buckets' history ends, in unix seconds, if that is a while ago */
  historyEnd?: number;
  /** What the contracts hold now, for the way back to normal. Undefined when it is too old to tell */
  queues?: PerContract<RequestQueue>;
}
