import type { WithdrawalException } from '@/pages/ethereum/bridges/withdrawals/utils/withdrawals';

export interface ExceptionsTableProps {
  rows: WithdrawalException[];
}

export interface ProvenCellProps {
  row: WithdrawalException;
}
