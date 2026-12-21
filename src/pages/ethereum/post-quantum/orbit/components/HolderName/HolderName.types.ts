import type { HolderNames } from '@/pages/ethereum/post-quantum/orbit/hooks/useHolderNames';

export interface HolderNameProps {
  /** The holder's key */
  id: string;
  names: HolderNames;
  className?: string;
}
