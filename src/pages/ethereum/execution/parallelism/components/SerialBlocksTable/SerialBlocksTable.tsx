import type { JSX } from 'react';

import type { IntBlockAccessListParallelism } from '@/api/types.gen';
import { DataTable, type DataTableColumn } from '@/components/DataTable';
import { BlockExplorerLink } from '@/components/Ethereum/BlockExplorerLink';
import { Alert } from '@/components/Feedback/Alert';
import { Card } from '@/components/Layout/Card';
import { MIN_SERIAL_BLOCK_TRANSACTIONS } from '@/pages/ethereum/execution/parallelism/constants';
import { sharePercent } from '@/pages/ethereum/execution/parallelism/utils/parallelism';
import { currentUtcDate, formatDayLabel } from '@/utils/time';

const numeric = { cellClassName: 'tabular-nums whitespace-nowrap' };
const percent = (value: number | undefined): string => `${(sharePercent(value) ?? 0).toFixed(1)}%`;

const columns: DataTableColumn<IntBlockAccessListParallelism>[] = [
  {
    id: 'block',
    header: 'Block',
    accessorKey: 'block_number',
    cell: ({ row }) => (
      <span className="flex items-center gap-2 text-foreground tabular-nums">
        {row.original.block_number}
        <BlockExplorerLink type="etherscan" blockNumber={row.original.block_number} />
      </span>
    ),
  },
  {
    id: 'transactions',
    header: 'Transactions',
    accessorKey: 'transaction_count',
    sortDescFirst: true,
    meta: numeric,
  },
  {
    id: 'independent',
    header: 'Write-independent',
    accessorKey: 'independent_transaction_share',
    cell: ({ row }) => percent(row.original.independent_transaction_share),
    meta: { cellClassName: 'text-foreground tabular-nums' },
  },
  {
    id: 'hottest',
    header: 'Transactions writing the hottest key',
    accessorKey: 'hottest_key_writer_count',
    sortDescFirst: true,
    meta: numeric,
  },
  {
    id: 'critical',
    header: 'Largest transaction',
    accessorKey: 'critical_path_share',
    cell: ({ row }) => percent(row.original.critical_path_share),
    sortDescFirst: true,
    meta: { ...numeric, columnClassName: 'hidden md:table-cell' },
  },
  {
    id: 'items',
    header: 'Access list items',
    accessorKey: 'bal_items',
    cell: ({ row }) => (row.original.bal_items ?? 0).toLocaleString(),
    sortDescFirst: true,
    meta: { ...numeric, columnClassName: 'hidden md:table-cell' },
  },
  {
    id: 'cap',
    header: 'Of item cap',
    accessorKey: 'bal_item_limit_used',
    cell: ({ row }) => percent(row.original.bal_item_limit_used),
    sortDescFirst: true,
    meta: { ...numeric, columnClassName: 'hidden lg:table-cell' },
  },
];

/**
 * One day's blocks with the smallest share of write-independent transactions, with the key most of their
 * transactions wrote, their largest transaction's share of execution gas and their access list against its item cap.
 */
export function SerialBlocksTable({
  day,
  blocks,
  isLoading,
  error,
}: {
  day: string;
  blocks: IntBlockAccessListParallelism[];
  isLoading: boolean;
  error: Error | null;
}): JSX.Element {
  return (
    <Card
      title={`Most serial blocks, ${formatDayLabel(day)}${day === currentUtcDate() ? ' so far' : ''}`}
      allowContentOverflow
    >
      {error ? (
        <Alert variant="error" title="Could not load the most serial blocks" description={error.message} />
      ) : (
        <DataTable
          data={blocks}
          columns={columns}
          isLoading={isLoading}
          pageSize={10}
          hideGlobalFilter
          hideColumnVisibility
          getRowId={row => String(row.block_number)}
          emptyMessage={`No block with ${MIN_SERIAL_BLOCK_TRANSACTIONS} or more transactions on this day`}
        />
      )}
    </Card>
  );
}
