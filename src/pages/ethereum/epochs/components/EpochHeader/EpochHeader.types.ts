import type { EpochStats } from '@/pages/ethereum/epochs/hooks';
import type { Stat } from '@/components/DataDisplay/Stats/Stats.types';

/**
 * Props for EpochHeader component
 */
export interface EpochHeaderProps {
  /** Epoch number */
  epoch: number;

  /** Epoch statistics */
  stats: EpochStats;

  /** Epoch start timestamp (Unix seconds) */
  timestamp: number;

  /** Extra stats after the epoch's own, such as payload outcomes after Gloas */
  extraStats?: Stat[];
}
