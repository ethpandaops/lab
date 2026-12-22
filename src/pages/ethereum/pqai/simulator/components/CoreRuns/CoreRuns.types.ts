import type { CoreLine } from '@/pages/ethereum/pqai/simulator/components/CoreLines';
import type { SimulatedRun } from '@/pages/ethereum/pqai/simulator/utils/simulation';

export interface CoreRunsProps {
  todayLabel: string;
  todayNeeded: Array<number | null>;
  today: { shares: Float32Array; order: number[] };
  label: string;
  lines: CoreLine[];
  facts: SimulatedRun[];
  /** The most common holder counts for ⅓, ½ and ⅔, shown beside the marks until a run is pointed at */
  needed: Array<number | null>;
  /** Each charted holder's middle share over the runs */
  middle: ArrayLike<number>;
  pinned: { label: string; lines: CoreLine[]; needed: Array<number | null> } | null;
  names: string[];
  /** Indexes of the holders to name under the chart, largest first */
  legend: number[];
  colors: string[];
  restColor: string;
  activeColor: string;
  picked: ReadonlySet<number> | null;
}
