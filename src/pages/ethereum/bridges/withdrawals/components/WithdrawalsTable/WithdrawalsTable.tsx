import type { JSX } from 'react';

import { DataTable, type DataTableColumn } from '@/components/DataTable';
import { Card } from '@/components/Layout/Card';
import { chainName, formatDuration } from '@/pages/ethereum/bridges/utils/bridges';
import type { ChainWithdrawals } from '@/pages/ethereum/bridges/withdrawals/utils/withdrawals';

import type { WithdrawalsTableProps } from './WithdrawalsTable.types';

const DASH = <span className="text-muted">-</span>;
const numeric = 'tabular-nums whitespace-nowrap text-right';

const count = (value: number | undefined): JSX.Element | string =>
  value === undefined ? DASH : value.toLocaleString('en-US');
const duration = (value: number | undefined): JSX.Element | string =>
  value === undefined ? DASH : formatDuration(value);

const columns: DataTableColumn<ChainWithdrawals>[] = [
  {
    id: 'chain',
    header: 'Chain',
    accessorFn: row => chainName(row.chain),
    meta: { cellClassName: 'text-foreground whitespace-nowrap' },
  },
  {
    id: 'proven',
    header: 'First proven',
    accessorFn: row => row.proven,
    sortUndefined: 'last',
    sortDescFirst: true,
    cell: ({ row }) => count(row.original.proven),
    meta: { cellClassName: numeric, columnClassName: 'hidden sm:table-cell' },
  },
  {
    id: 'finalized',
    header: 'Finalized',
    accessorKey: 'finalized',
    sortDescFirst: true,
    cell: ({ row }) => count(row.original.finalized),
    meta: { cellClassName: `${numeric} text-foreground` },
  },
  {
    id: 'open',
    header: 'Open',
    accessorFn: row => row.open,
    sortUndefined: 'last',
    sortDescFirst: true,
    cell: ({ row }) => count(row.original.open),
    meta: { cellClassName: numeric },
  },
  {
    id: 'pastWindow',
    header: 'Matured, not finalized',
    accessorFn: row => row.pastWindow,
    sortUndefined: 'last',
    sortDescFirst: true,
    cell: ({ row }) => count(row.original.pastWindow),
    meta: { cellClassName: numeric, columnClassName: 'hidden md:table-cell' },
  },
  {
    id: 'reproving',
    header: 'Needs new proof',
    accessorFn: row => row.reproving,
    sortUndefined: 'last',
    sortDescFirst: true,
    cell: ({ row }) => count(row.original.reproving),
    meta: { cellClassName: numeric, columnClassName: 'hidden md:table-cell' },
  },
  {
    id: 'median',
    header: 'Proof to finalized, median',
    accessorFn: row => row.median,
    sortUndefined: 'last',
    cell: ({ row }) => duration(row.original.median),
    meta: { cellClassName: numeric, columnClassName: 'hidden sm:table-cell' },
  },
  {
    id: 'p90',
    header: 'p90',
    accessorFn: row => row.p90,
    sortUndefined: 'last',
    cell: ({ row }) => duration(row.original.p90),
    meta: { cellClassName: numeric, columnClassName: 'hidden md:table-cell' },
  },
];

/**
 * Each chain's withdrawals over the last 30 days: how many were first proven and finalized, how many proven in that
 * time are still open, matured and not finalized, or waiting for a new proof, and the median and p90 time from proof
 * to finalized.
 */
export function WithdrawalsTable({ rows }: WithdrawalsTableProps): JSX.Element {
  return (
    <Card
      title="By chain"
      subtitle="Last 30 days. Open counts cover withdrawals proven in that time. Chains that withdraw in one transaction count finalized only"
      allowContentOverflow
    >
      <DataTable
        data={rows}
        columns={columns}
        pageSize={10}
        hideGlobalFilter
        hideColumnVisibility
        getRowId={row => row.chain}
        emptyMessage="No withdrawals for this chain in the last 30 days"
      />
    </Card>
  );
}
