import type { OutcomeBucket, RequestType } from '@/pages/ethereum/validators/utils/execution-requests';

export interface RequestOutcomesProps {
  /** Each type's outcomes per hour or UTC day, oldest first, up to the newest one the data has reached */
  buckets: Record<RequestType, OutcomeBucket[]>;
  /** How far the data goes, in unix seconds. The newest hour or day can end after it */
  decidedUntil: number;
  /** Unix seconds the time axis starts and ends at */
  from: number;
  to: number;
  /** Now, in unix seconds */
  now: number;
}

export interface OutcomeGraphProps extends Omit<RequestOutcomesProps, 'buckets'> {
  type: RequestType;
  buckets: OutcomeBucket[];
  /** Draws it tall. The others are strips */
  isMain: boolean;
  /** Leaves room for junk under the line */
  hasJunkLane: boolean;
}
