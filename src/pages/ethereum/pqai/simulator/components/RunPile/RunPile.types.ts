import type { PileColumn } from '@/pages/ethereum/pqai/simulator/utils/columns';

export interface RunPileProps {
  /** Holders each run needed */
  needed: Array<number | null>;
  runs: number;
  columns: PileColumn[];
  today: number | null;
  pinned?: number | null;
  /** What that many holders can do, such as "Stop finality" */
  power: string;
}
