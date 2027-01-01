import type { ChainProofs } from '@/pages/ethereum/bridges/utils/bridges';

export interface ProofsTableProps {
  rows: ChainProofs[];
  /** Changes with what the rows were picked by, which sends the table back to its first page */
  resetKey?: string;
}
