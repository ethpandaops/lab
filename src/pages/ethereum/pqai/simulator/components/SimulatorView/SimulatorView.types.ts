import type { HolderNames } from '@/pages/ethereum/pqai/orbit/hooks/useHolderNames';
import type { Scenario } from '@/pages/ethereum/pqai/simulator/utils/scenario';
import type { SimulationResult } from '@/pages/ethereum/pqai/simulator/utils/simulation';
import type { TodayCore } from '@/pages/ethereum/pqai/simulator/utils/today';

/** A scenario and the simulation's answer to it */
export interface Answer {
  scenario: Scenario;
  result: SimulationResult;
}

export interface SimulatorViewProps {
  scenario: Scenario;
  onScenario: (patch: Partial<Scenario>) => void;
  /** The latest answer, on screen while the next one runs. Null until the first */
  shown: Answer | null;
  running: boolean;
  /** Whether the simulation stopped with an error */
  failed: boolean;
  onRetry: () => void;
  pinned: Answer | null;
  onPin: () => void;
  onUnpin: () => void;
  /** The page's URL with every setting, for the Copy link button */
  link: () => string;
  /** Day the validators are from */
  day: string | null;
  today: TodayCore | null;
  /** Validators and stake of each holder today */
  holders: ReadonlyMap<string, { validators: number; eth: number }>;
  /** The 20 largest, largest first, with their names */
  largest: Array<{ id: string; name: string }>;
  /** Holders with a colour of their own, and those colours */
  charted: string[];
  colors: string[];
  restColor: string;
  names: HolderNames;
  /** Forks between the snapshot and the simulated one */
  forks: Array<{ day: string; name: string; expected: boolean }>;
  /** The last day what stakers did is recorded for, up to the day the validators are from */
  through: string | null;
  /** Whether the queue tables could be read */
  withQueues: boolean;
  /** ETH in the core when nobody merges at the fork, and when everyone does, with the other settings as they are */
  span: { nobody: number; everyone: number } | null;
  /** Whether the page was opened from a link made before the model last changed */
  older: boolean;
}
