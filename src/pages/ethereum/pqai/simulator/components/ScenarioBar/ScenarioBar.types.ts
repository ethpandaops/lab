import type { ReactNode } from 'react';

import type { Scenario } from '@/pages/ethereum/pqai/simulator/utils/scenario';

export interface ScenarioBarProps {
  scenario: Scenario;
  snapshotDay: string;
  disabled: boolean;
  onChange: (patch: Partial<Scenario>) => void;
  /** Puts every setting back to its default */
  onReset: () => void;
  /** Whether the other settings are open under the bar */
  open: boolean;
  onOpen: (open: boolean) => void;
  /** The other settings, when open */
  children: ReactNode;
}
