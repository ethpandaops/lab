import type { FctOpWithdrawal } from '@/api/types.gen';
import type { BadgeColor } from '@/components/Elements/Badge';

export interface ExceptionsTableProps {
  rows: FctOpWithdrawal[];
  /** Changes with what the rows were picked by, which sends the table back to its first page */
  resetKey?: string;
  title: string;
  subtitle: string;
  emptyMessage: string;
  /** Adds a column with each withdrawal's state, such as why it waits on its owner */
  state?: (withdrawal: FctOpWithdrawal) => { label: string; color: BadgeColor } | undefined;
  /** Leaves out the dispute game's status, when the state says it */
  hideGame?: boolean;
}

export interface ProvenCellProps {
  withdrawal: FctOpWithdrawal;
}
