import type { CountBy } from '@/pages/ethereum/pqai/simulator/utils/owners';

export interface ViewSwitchProps {
  value: CountBy;
  onChange: (view: CountBy) => void;
}
