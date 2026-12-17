import type { JSX } from 'react';

import { DataTable, type DataTableColumn } from '@/components/DataTable';
import { Card } from '@/components/Layout/Card';
import { formatDayLabel, toUtcDate } from '@/utils/time';
import { chainName, formatChange, formatDuration, proofKindName } from '@/pages/ethereum/bridges/utils/bridges';
import type { ChainSummary } from '@/pages/ethereum/bridges/overview/utils/overview';

import type { ChainSummaryTableProps } from './ChainSummaryTable.types';

const DASH = <span className="text-muted">-</span>;
const numeric = { cellClassName: 'tabular-nums whitespace-nowrap text-right' };

const columns: DataTableColumn<ChainSummary>[] = [
  {
    id: 'chain',
    header: 'Chain',
    accessorFn: row => chainName(row.chain),
    meta: { cellClassName: 'text-foreground whitespace-nowrap' },
  },
  {
    id: 'held',
    header: 'ETH held',
    accessorFn: row => row.ethHeld ?? -1,
    sortDescFirst: true,
    cell: ({ row }) =>
      row.original.ethHeld !== undefined ? (
        row.original.ethHeld.toLocaleString('en-US', { maximumFractionDigits: 0 })
      ) : row.original.heldWith ? (
        <span className="text-muted">With {chainName(row.original.heldWith)}</span>
      ) : (
        DASH
      ),
    meta: { cellClassName: 'tabular-nums whitespace-nowrap text-right text-foreground' },
  },
  {
    id: 'change',
    header: '30 d',
    accessorFn: row =>
      row.ethHeld !== undefined && row.ethHeldBefore ? row.ethHeld / row.ethHeldBefore - 1 : undefined,
    sortUndefined: 'last',
    cell: ({ row }) =>
      row.original.ethHeld !== undefined && row.original.ethHeldBefore
        ? formatChange(row.original.ethHeldBefore, row.original.ethHeld)
        : DASH,
    meta: { ...numeric, columnClassName: 'hidden sm:table-cell' },
  },
  {
    id: 'proofs',
    header: 'Proofs',
    enableSorting: false,
    cell: ({ row }) =>
      row.original.cadence.length ? (
        <div className="flex flex-col">
          {row.original.cadence.map(({ kind, averageGap, longestGap }) => (
            <span key={kind} className="whitespace-nowrap">
              <span className="hidden sm:inline">{proofKindName(kind)} </span>
              {averageGap !== null && `every ${formatDuration(averageGap)}`}
              {longestGap !== null && (
                <span className="block text-xs text-muted">longest {formatDuration(longestGap)}</span>
              )}
            </span>
          ))}
        </div>
      ) : (
        DASH
      ),
  },
  {
    id: 'finalize',
    header: 'Proof to finalized',
    accessorFn: row => row.medianToFinalize,
    sortUndefined: 'last',
    cell: ({ row }) =>
      row.original.medianToFinalize !== undefined ? formatDuration(row.original.medianToFinalize) : DASH,
    meta: { ...numeric, columnClassName: 'hidden md:table-cell' },
  },
  {
    id: 'lastChange',
    header: 'Last contract change',
    accessorFn: row => row.lastChange,
    sortUndefined: 'last',
    sortDescFirst: true,
    cell: ({ row }) =>
      row.original.lastChange !== undefined ? (
        formatDayLabel(toUtcDate(row.original.lastChange))
      ) : (
        <span className="text-muted">None in 90 d</span>
      ),
    meta: { cellClassName: 'whitespace-nowrap', columnClassName: 'hidden md:table-cell' },
  },
];

/**
 * One row per chain: ETH its bridge holds on Ethereum and its 30-day change, how often it posts proofs, its median
 * time to finalize a withdrawal, and its latest contract change.
 */
export function ChainSummaryTable({ rows, day }: ChainSummaryTableProps): JSX.Element {
  return (
    <Card
      title="By chain"
      subtitle={
        day
          ? `ETH held at the end of ${formatDayLabel(day)} (UTC). Change, proofs and median proof to finalized over 30 days`
          : undefined
      }
      allowContentOverflow
    >
      <DataTable
        data={rows}
        columns={columns}
        pageSize={10}
        hideGlobalFilter
        hideColumnVisibility
        getRowId={row => row.chain}
        emptyMessage="No bridge data for this chain"
      />
    </Card>
  );
}
