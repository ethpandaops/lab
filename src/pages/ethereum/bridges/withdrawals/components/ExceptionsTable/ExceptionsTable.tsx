import type { JSX } from 'react';

import { DataTable, type DataTableColumn } from '@/components/DataTable';
import { Badge, type BadgeColor } from '@/components/Elements/Badge';
import { Card } from '@/components/Layout/Card';
import { formatEthValue, truncateAddress, weiToEth } from '@/utils/ethereum';
import { formatDayLabel, toUtcDate } from '@/utils/time';
import { chainName } from '@/pages/ethereum/bridges/utils/bridges';
import { EXCEPTION_NAMES, type WithdrawalException } from '@/pages/ethereum/bridges/withdrawals/utils/withdrawals';

import type { ExceptionsTableProps } from './ExceptionsTable.types';

/** Status of the dispute game the latest proof points at */
const GAME_STATUS: Record<string, { label: string; color: BadgeColor }> = {
  in_progress: { label: 'In progress', color: 'blue' },
  challenger_wins: { label: 'Challenger won', color: 'gray' },
  defender_wins: { label: 'Defender won', color: 'gray' },
};

const proven = (row: WithdrawalException): string =>
  row.withdrawal.last_proven_date_time ? formatDayLabel(toUtcDate(row.withdrawal.last_proven_date_time)) : '-';

const columns: DataTableColumn<WithdrawalException>[] = [
  {
    id: 'issue',
    header: 'Issue',
    accessorFn: row => EXCEPTION_NAMES[row.kind],
    cell: ({ row }) => (
      <div className="flex flex-col gap-1">
        <Badge color={row.original.kind === 'past_window' ? 'gray' : 'red'} variant="flat">
          {EXCEPTION_NAMES[row.original.kind]}
        </Badge>
        <span className="text-xs text-muted sm:hidden">
          {chainName(row.original.withdrawal.chain)}, proven {proven(row.original)}
        </span>
      </div>
    ),
    meta: { cellClassName: 'whitespace-nowrap' },
  },
  {
    id: 'chain',
    header: 'Chain',
    accessorFn: row => chainName(row.withdrawal.chain),
    meta: { cellClassName: 'whitespace-nowrap text-foreground', columnClassName: 'hidden sm:table-cell' },
  },
  {
    id: 'proof',
    header: 'Latest proof',
    enableSorting: false,
    cell: ({ row }) =>
      row.original.withdrawal.last_proof_transaction_hash ? (
        <a
          href={`https://etherscan.io/tx/${row.original.withdrawal.last_proof_transaction_hash}`}
          target="_blank"
          rel="noopener noreferrer"
          className="font-mono text-primary hover:underline"
        >
          {truncateAddress(row.original.withdrawal.last_proof_transaction_hash)}
        </a>
      ) : (
        '-'
      ),
    meta: { columnClassName: 'hidden md:table-cell' },
  },
  {
    id: 'proven',
    header: 'Last proven',
    accessorFn: row => row.withdrawal.last_proven_date_time,
    cell: ({ row }) => proven(row.original),
    meta: { cellClassName: 'whitespace-nowrap tabular-nums', columnClassName: 'hidden sm:table-cell' },
  },
  {
    id: 'value',
    header: 'ETH',
    accessorFn: row => (row.withdrawal.withdrawal_value ? weiToEth(row.withdrawal.withdrawal_value) : undefined),
    sortUndefined: 'last',
    sortDescFirst: true,
    cell: ({ row }) =>
      row.original.withdrawal.withdrawal_value
        ? formatEthValue(weiToEth(row.original.withdrawal.withdrawal_value))
        : '-',
    meta: { cellClassName: 'whitespace-nowrap tabular-nums text-right' },
  },
  {
    id: 'game',
    header: 'Its game',
    accessorFn: row => row.withdrawal.latest_proof_dispute_game_status ?? undefined,
    sortUndefined: 'last',
    cell: ({ row }) => {
      const status = GAME_STATUS[row.original.withdrawal.latest_proof_dispute_game_status ?? ''];
      return status ? (
        <Badge color={status.color} variant="flat">
          {status.label}
        </Badge>
      ) : (
        '-'
      );
    },
    meta: { cellClassName: 'whitespace-nowrap' },
  },
];

/**
 * Open withdrawals proven in the last 30 days that need a look: proven with no matching message on L2, proven with
 * data that doesn't match the withdrawal hash, or matured and not finalized. Each shows the status of the dispute
 * game its latest proof points at, which decides whether it can be finalized.
 */
export function ExceptionsTable({ rows }: ExceptionsTableProps): JSX.Element {
  return (
    <Card title="Needs a look" subtitle="Open withdrawals proven in the last 30 days" allowContentOverflow>
      <DataTable
        data={rows}
        columns={columns}
        pageSize={10}
        hideGlobalFilter
        hideColumnVisibility
        getRowId={row => `${row.withdrawal.chain}-${row.withdrawal.withdrawal_hash}`}
        emptyMessage="Nothing to flag in the last 30 days"
      />
    </Card>
  );
}
