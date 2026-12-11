import type { ByExposure, KeyExposure } from '@/pages/ethereum/post-quantum/bunker-mode/utils/key-exposure';

export interface LargestAddressesTableProps {
  /** Range's last day, whose balances the table ranks */
  day: string;
  /** Range's first day, which the change column measures from */
  fromDay: string;
  /** Holders at the cutoff or above on `day` by key exposure, which the filter counts */
  holders: ByExposure;
  /** ETH/USD close on `day`, null without one */
  price: number | null;
  /** Key exposure the table lists, or every one */
  filter: KeyExposure | 'all';
  onFilterChange: (filter: KeyExposure | 'all') => void;
}
