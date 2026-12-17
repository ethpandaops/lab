import type { FctOpWithdrawal } from '@/api/types.gen';

export interface ExceptionsTableProps {
  rows: FctOpWithdrawal[];
}

export interface ProvenCellProps {
  withdrawal: FctOpWithdrawal;
}
