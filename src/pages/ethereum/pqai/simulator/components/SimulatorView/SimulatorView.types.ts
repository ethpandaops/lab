import type { HolderNames } from '@/pages/ethereum/pqai/orbit/hooks/useHolderNames';
import type { CoreDay } from '@/pages/ethereum/pqai/orbit/utils/core';
import type { Scenario } from '@/pages/ethereum/pqai/simulator/utils/scenario';
import type { SimulationResult } from '@/pages/ethereum/pqai/simulator/utils/simulation';

/** The core as recorded, counted as the results are */
export interface TodayCore extends CoreDay {
  /** Active validators, in and out of the core */
  validators: number;
  /** Fewest holders that pass ⅓, ½ and ⅔ */
  needed: Array<number | null>;
}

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
  /** The largest organisations, largest first, with their names */
  largest: Array<{ id: string; name: string }>;
  /** Holders with a colour of their own, and those colours */
  charted: string[];
  colors: string[];
  restColor: string;
  names: HolderNames;
  /** Whether the queue tables could be read */
  withQueues: boolean;
}
