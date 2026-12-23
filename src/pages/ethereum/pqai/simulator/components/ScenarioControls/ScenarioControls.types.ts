import type { Scenario } from '@/pages/ethereum/pqai/simulator/utils/scenario';

export interface ScenarioControlsProps {
  scenario: Scenario;
  /** The 20 largest, largest first, with their names */
  largest: Array<{ id: string; name: string }>;
  snapshotDay: string;
  /** Epochs a validator outside the core waits for a turn in the orbit, on average */
  orbitWaitEpochs: number | null;
  /** Whether the results on screen are still to come for these settings */
  running: boolean;
  disabled: boolean;
  /** Whether the slider for the largest is in this card, or already beside the rings */
  withMergers: boolean;
  /** Opens the other settings in a sheet. Without it they open in the card */
  onAdvanced?: () => void;
  onChange: (patch: Partial<Scenario>) => void;
  /** Index of the run read out, from the innermost ring, or null */
  active: number | null;
  runs: number;
  onActive: (row: number | null) => void;
}
