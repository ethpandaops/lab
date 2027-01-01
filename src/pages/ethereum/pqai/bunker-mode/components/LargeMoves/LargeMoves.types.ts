import type { Move } from '@/pages/ethereum/pqai/bunker-mode/utils/key-exposure';

export interface LargeMovesProps {
  /** Range's first and last day */
  fromDay: string;
  toDay: string;
  /** Percentage points the never-signed share moved over the range */
  points: number;
  /** Addresses whose never-signed ETH changed by the large-move threshold or more, largest first */
  moves: Move[];
  /** Changes with what the rows were picked by, which sends the table back to its first page */
  resetKey?: string;
  isLoading: boolean;
  error: Error | null;
}
