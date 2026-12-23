import type { Scenario } from '@/pages/ethereum/pqai/simulator/utils/scenario';

export interface SettingsPanelProps {
  scenario: Scenario;
  /** The 20 largest, largest first, with their names */
  largest: Array<{ id: string; name: string }>;
  /** Epochs a validator outside the core waits for a turn in the orbit, on average */
  orbitWaitEpochs: number | null;
  onChange: (patch: Partial<Scenario>) => void;
  /** Index of the run read out, from the innermost ring, or null */
  active: number | null;
  runs: number;
  onActive: (row: number | null) => void;
  onClose: () => void;
  /** Whether it opens under the bar rather than in a sheet */
  docked?: boolean;
}
