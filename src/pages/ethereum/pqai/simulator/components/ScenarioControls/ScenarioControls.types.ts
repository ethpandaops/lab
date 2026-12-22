import type { Scenario } from '@/pages/ethereum/pqai/simulator/utils/scenario';

export interface ScenarioControlsProps {
  scenario: Scenario;
  /** The largest organisations, largest first, with their names */
  largest: Array<{ id: string; name: string }>;
  snapshotDay: string;
  disabled: boolean;
  onChange: (patch: Partial<Scenario>) => void;
}
