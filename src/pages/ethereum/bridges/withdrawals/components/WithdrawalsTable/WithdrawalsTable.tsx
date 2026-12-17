import type { JSX } from 'react';

import { DataTable, type DataTableColumn } from '@/components/DataTable';
import { Card } from '@/components/Layout/Card';
import { BRIDGE_CHAIN_IDS, type BridgeChain } from '@/pages/ethereum/bridges/constants';
import { chainName, formatDuration, type FinalizationTimes } from '@/pages/ethereum/bridges/utils/bridges';

import type { WithdrawalsTableProps } from './WithdrawalsTable.types';

const numeric = 'tabular-nums whitespace-nowrap';

const DASH = <span className="text-muted">-</span>;

const columns: DataTableColumn<FinalizationTimes>[] = [
  {
    id: 'chain',
    header: 'Chain',
    accessorFn: row => chainName(row.chain),
    sortingFn: (a, b) =>
      BRIDGE_CHAIN_IDS.indexOf(a.original.chain as BridgeChain) -
      BRIDGE_CHAIN_IDS.indexOf(b.original.chain as BridgeChain),
    meta: { cellClassName: 'text-foreground whitespace-nowrap' },
  },
  {
    id: 'finalized',
    header: 'Finalized',
    accessorKey: 'finalized',
    sortDescFirst: true,
    cell: ({ row }) => row.original.finalized.toLocaleString('en-US'),
    meta: { cellClassName: `${numeric} text-foreground` },
  },
  {
    id: 'median',
    header: 'Median',
    accessorFn: row => row.median ?? undefined,
    sortUndefined: 'last',
    cell: ({ row }) => (row.original.median === null ? DASH : formatDuration(row.original.median)),
    meta: { cellClassName: numeric },
  },
  {
    id: 'p90',
    header: 'p90',
    accessorFn: row => row.p90 ?? undefined,
    sortUndefined: 'last',
    cell: ({ row }) => (row.original.p90 === null ? DASH : formatDuration(row.original.p90)),
    meta: { cellClassName: numeric },
  },
];

/** Each OP Stack chain's withdrawals finalized over the last 30 days, and the median and p90 time from proof */
export function WithdrawalsTable({ rows }: WithdrawalsTableProps): JSX.Element {
  return (
    <Card
      title="Proof to finalized"
      subtitle="Withdrawals finalized in the last 30 days, timed from their latest proof"
      allowContentOverflow
    >
      <DataTable
        data={[...rows].sort(
          (a, b) => BRIDGE_CHAIN_IDS.indexOf(a.chain as BridgeChain) - BRIDGE_CHAIN_IDS.indexOf(b.chain as BridgeChain)
        )}
        columns={columns}
        pageSize={10}
        hideGlobalFilter
        hideColumnVisibility
        getRowId={row => row.chain}
        emptyMessage="No withdrawals finalized in the last 30 days"
      />
    </Card>
  );
}
