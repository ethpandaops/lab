import type { HolderNames } from '@/pages/ethereum/pqai/orbit/hooks/useHolderNames';

export interface HolderNameProps {
  /** The holder's key */
  id: string;
  names: HolderNames;
  className?: string;
}
