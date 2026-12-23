import type { HolderNames } from '@/pages/ethereum/pqai/orbit/hooks/useHolderNames';
import type { Spread } from '@/pages/ethereum/pqai/simulator/utils/simulation';

export interface HolderRow {
  id: string;
  color: string;
  /** Share of the core in each run */
  runs: Float32Array;
  share: Spread;
  today: number;
  pinned: number | null;
  /** Runs in which the holder is among the fewest that pass ⅓, ½ and ⅔ */
  passing: number[];
  /** Validators at the fork over the runs, and today */
  validators: Spread | null;
  validatorsToday: number | null;
}

export interface HoldersTableProps {
  rows: HolderRow[];
  names: HolderNames;
  /** What a holder is called in this view, such as "ETH owner" */
  title: string;
  hasPinned: boolean;
  certain: boolean;
  /** End of the share scale every row is drawn on */
  max: number;
}
