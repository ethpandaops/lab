import type { BridgeChain } from '@/pages/ethereum/bridges/constants';

export interface ChainFilterProps {
  /** Chains to offer, in order; defaults to every bridge chain */
  chains?: readonly BridgeChain[];
  /** Disables the menu, such as while the data it filters loads */
  disabled?: boolean;
}
