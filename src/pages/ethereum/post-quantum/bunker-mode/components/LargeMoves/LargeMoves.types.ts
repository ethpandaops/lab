import type { Move } from '@/pages/ethereum/post-quantum/bunker-mode/utils/key-exposure';

export interface LargeMovesProps {
  /** Range's first and last day */
  fromDay: string;
  toDay: string;
  /** Percentage points the never-signed share moved over the range */
  points: number;
  /** Addresses whose never-signed ETH changed by the large-move threshold or more, largest first */
  moves: Move[];
  isLoading: boolean;
  error: Error | null;
}
