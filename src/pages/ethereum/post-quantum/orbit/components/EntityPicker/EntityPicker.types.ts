import type { HolderNames } from '@/pages/ethereum/post-quantum/orbit/hooks/useHolderNames';

export interface EntityPickerProps {
  legend: string;
  /** Entities to offer, largest first */
  options: string[];
  selected: string[];
  onChange: (selected: string[]) => void;
  disabled?: boolean;
  /** Display names and pages of the holders, as the page counts them */
  names: HolderNames;
}
