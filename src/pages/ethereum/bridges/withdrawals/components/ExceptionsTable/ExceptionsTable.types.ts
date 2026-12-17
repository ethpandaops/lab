import type { WithdrawalException } from '@/pages/ethereum/bridges/withdrawals/utils/withdrawals';

export interface ExceptionsTableProps {
  rows: WithdrawalException[];
  /** Withdrawals with no matching L2 message left out of the list; undefined when every one is listed */
  unlisted?: number;
}

export interface ProvenCellProps {
  row: WithdrawalException;
}
