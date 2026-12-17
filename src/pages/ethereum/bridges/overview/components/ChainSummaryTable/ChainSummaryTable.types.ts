import type { ChainSummary } from '@/pages/ethereum/bridges/overview/utils/overview';

export interface ChainSummaryTableProps {
  rows: ChainSummary[];
  /** The latest day of escrow balances */
  day?: string;
  /** Whether the contract changes have data on this network, so the last change column means something */
  showLastChange: boolean;
}
