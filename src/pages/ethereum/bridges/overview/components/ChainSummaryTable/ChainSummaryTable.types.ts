import type { ChainSummary } from '@/pages/ethereum/bridges/overview/utils/overview';

export interface ChainSummaryTableProps {
  rows: ChainSummary[];
  /** The latest day of escrow balances */
  day?: string;
  /** Whether to show the ETH held and 30-day change columns, which wait for the escrow history to be indexed */
  showHeld: boolean;
  /** Whether the contract changes have data on this network, so the last change column means something */
  showLastChange: boolean;
}
