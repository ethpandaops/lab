import type { JSX } from 'react';
import { Link } from '@tanstack/react-router';

import { DataTable, type DataTableColumn } from '@/components/DataTable';
import { Card } from '@/components/Layout/Card';
import { formatDayLabel, toUtcDate } from '@/utils/time';
import {
  chainName,
  custodyName,
  formatChange,
  formatDuration,
  proofKindName,
} from '@/pages/ethereum/bridges/utils/bridges';
import { CHANGE_GROUPS } from '@/pages/ethereum/bridges/constants';
import type { ChainSummary } from '@/pages/ethereum/bridges/overview/utils/overview';
import { ChainName } from '@/pages/ethereum/bridges/components/ChainName';

import type { ChainSummaryTableProps } from './ChainSummaryTable.types';

const DASH = <span className="text-muted">-</span>;
const numeric = { cellClassName: 'tabular-nums whitespace-nowrap' };

const columns: DataTableColumn<ChainSummary>[] = [
  {
    id: 'chain',
    header: 'Chain',
    accessorFn: row => custodyName(row.chain),
    cell: ({ row }) => <ChainName chain={row.original.chain} custody />,
    meta: { cellClassName: 'text-foreground whitespace-nowrap' },
  },
  {
    id: 'held',
    header: 'ETH held',
    accessorFn: row => row.ethHeld ?? -1,
    sortDescFirst: true,
    cell: ({ row }) =>
      row.original.ethHeld !== undefined ? (
        <>
          {row.original.ethHeld.toLocaleString('en-US', { maximumFractionDigits: 0 })}
          {row.original.holdsFor.length > 0 && (
            <span className="block text-xs text-muted">incl. {row.original.holdsFor.map(chainName).join(', ')}</span>
          )}
        </>
      ) : row.original.heldWith ? (
        <span className="text-muted">With {chainName(row.original.heldWith)}</span>
      ) : (
        DASH
      ),
    meta: { cellClassName: 'tabular-nums whitespace-nowrap text-foreground' },
  },
  {
    id: 'change',
    header: '30 d change',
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
    header: 'Proofs posted',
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
    header: 'Proof to payout',
    accessorFn: row => row.medianToFinalize,
    sortUndefined: 'last',
    cell: ({ row }) =>
      row.original.medianToFinalize !== undefined ? formatDuration(row.original.medianToFinalize) : DASH,
    meta: { ...numeric, columnClassName: 'hidden md:table-cell' },
  },
  {
    id: 'lastChange',
    header: 'Last change',
    accessorFn: row => row.lastChange?.time,
    sortUndefined: 'last',
    sortDescFirst: true,
    cell: ({ row }) =>
      row.original.lastChange !== undefined ? (
        <>
          <Link
            to="/ethereum/bridges"
            search={{ tab: 'changes', chain: row.original.chain }}
            title={`${chainName(row.original.chain)} contract changes`}
            className="text-primary hover:underline"
          >
            {formatDayLabel(toUtcDate(row.original.lastChange.time))}
          </Link>
          <span className="block text-xs text-muted">{CHANGE_GROUPS[row.original.lastChange.group]}</span>
        </>
      ) : (
        <span className="text-muted">None in 90 d</span>
      ),
    meta: { cellClassName: 'whitespace-nowrap', columnClassName: 'hidden md:table-cell' },
  },
];

/**
 * One row per chain: ETH its bridge holds on Ethereum and its 30-day change, how often it proposes state for
 * withdrawals to be proven against, its median time from proof to finalized, and its latest contract change.
 */
const HELD_COLUMNS = new Set(['held', 'change']);

/** While the escrow history is indexed: no ETH held columns, which leaves room for proof to finalized on phones */
const indexingColumns = columns
  .filter(column => !HELD_COLUMNS.has(column.id ?? ''))
  .map(column => (column.id === 'finalize' ? { ...column, meta: numeric } : column));

export function ChainSummaryTable({ rows, day, showHeld, showLastChange }: ChainSummaryTableProps): JSX.Element {
  return (
    <Card
      title="By chain"
      subtitle={[
        'Last 30 days',
        ...(showHeld && day ? [`ETH held on ${formatDayLabel(day)}`] : []),
        ...(showLastChange ? ['Last change over 90 days'] : []),
      ].join('. ')}
      allowContentOverflow
    >
      <DataTable
        data={
          showHeld
            ? rows
            : rows.filter(
                row =>
                  row.cadence.length > 0 ||
                  row.medianToFinalize !== undefined ||
                  (showLastChange && row.lastChange !== undefined)
              )
        }
        columns={(showHeld ? columns : indexingColumns).filter(column => showLastChange || column.id !== 'lastChange')}
        pageSize={10}
        hideGlobalFilter
        hideColumnVisibility
        getRowId={row => row.chain}
        emptyMessage="No bridge data for this chain"
      />
    </Card>
  );
}
