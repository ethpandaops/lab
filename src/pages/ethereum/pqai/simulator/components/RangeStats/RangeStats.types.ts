import type { Spread } from '@/pages/ethereum/pqai/simulator/utils/simulation';

export interface RangeStat {
  name: string;
  /** One value per run */
  values: number[];
  spread: Spread;
  today: number;
  pinned: number | null;
  format: (value: number) => string;
  /** The unit `format` ends with, written once in a range */
  unit?: string;
}

export interface RangeStatsProps {
  stats: RangeStat[];
  certain: boolean;
}
