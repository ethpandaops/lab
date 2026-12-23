import type { AdvancedTab, Scenario } from '@/pages/ethereum/pqai/simulator/utils/scenario';

export interface AdvancedControlsProps {
  tab: AdvancedTab;
  scenario: Scenario;
  /** The 20 largest, largest first, with their names */
  largest: Array<{ id: string; name: string }>;
  /** Epochs a validator outside the core waits for a turn in the orbit, on average */
  orbitWaitEpochs: number | null;
  disabled: boolean;
  onChange: (patch: Partial<Scenario>) => void;
  /** Index of the run read out, from the innermost ring, or null */
  active: number | null;
  runs: number;
  onActive: (row: number | null) => void;
}
