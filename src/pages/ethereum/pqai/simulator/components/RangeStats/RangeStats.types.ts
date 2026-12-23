import type { Spread } from '@/pages/ethereum/pqai/simulator/utils/simulation';

export interface RangeStat {
  name: string;
  /** One value per run */
  values: number[];
  spread: Spread;
  today: number;
  /** What today's value is of: the chain, or a core of today's validators, which don't vote that way yet */
  now: 'Today' | 'Core today';
  pinned: number | null;
  format: (value: number) => string;
  /** The unit `format` ends with, written once in a range */
  unit?: string;
}

export interface RangeStatsProps {
  stats: RangeStat[];
  certain: boolean;
}
