import type { ChainSummary } from '@/pages/ethereum/bridges/overview/utils/overview';

export interface ChainSummaryTableProps {
  rows: ChainSummary[];
  /** The latest day of escrow balances */
  day?: string;
}
