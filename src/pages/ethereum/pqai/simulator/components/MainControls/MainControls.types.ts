import type { Scenario } from '@/pages/ethereum/pqai/simulator/utils/scenario';

interface MainControlProps {
  scenario: Scenario;
  onChange: (patch: Partial<Scenario>) => void;
}

export interface RowControlProps extends MainControlProps {
  /** Whether it is one of a row of controls, on one line */
  inRow?: boolean;
}

export interface ForkDateProps extends RowControlProps {
  snapshotDay: string;
}

export interface MainControlsProps extends MainControlProps {
  snapshotDay: string;
  /** Whether the slider for the largest is among them, or already beside the rings */
  withMergers: boolean;
}
