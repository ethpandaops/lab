import type { JSX } from 'react';

import { DataTable, type DataTableColumn } from '@/components/DataTable';
import { Card } from '@/components/Layout/Card';
import { formatDayLabel, toUtcDate } from '@/utils/time';
import {
  formatDuration,
  proofKindName,
  proofsChainName,
  type ChainProofs,
} from '@/pages/ethereum/bridges/utils/bridges';
import { ChainNames } from '@/pages/ethereum/bridges/components/ChainName';

import type { ProofsTableProps } from './ProofsTable.types';

const DASH = <span className="text-muted">-</span>;
const numeric = 'tabular-nums whitespace-nowrap';
const count = (value: number): string => value.toLocaleString('en-US');
const duration = (value: number | null): JSX.Element | string => (value === null ? DASH : formatDuration(value));

const columns: DataTableColumn<ChainProofs>[] = [
  {
    id: 'chain',
    header: 'Chain',
    accessorFn: proofsChainName,
    enableSorting: false,
    cell: ({ row }) => (
      <>
        <ChainNames chains={[row.original.chain, ...row.original.sharedWith]} />
        {row.original.replacedAfter !== undefined && (
          <span className="block text-xs text-muted">
            until {formatDayLabel(toUtcDate(row.original.replacedAfter))}
          </span>
        )}
      </>
    ),
    meta: { cellClassName: 'text-foreground whitespace-normal' },
  },
  {
    id: 'kind',
    header: 'Kind',
    accessorFn: row => proofKindName(row.kind),
    meta: { cellClassName: 'whitespace-nowrap', columnClassName: 'hidden md:table-cell' },
  },
  {
    id: 'created',
    header: 'Posted',
    accessorKey: 'created',
    sortDescFirst: true,
    cell: ({ row }) => count(row.original.created),
    meta: { cellClassName: `${numeric} text-foreground` },
  },
  {
    id: 'contested',
    header: 'Contested',
    accessorKey: 'contested',
    sortDescFirst: true,
    cell: ({ row }) => (row.original.kind === 'lighter_batch' ? DASH : count(row.original.contested)),
    meta: { cellClassName: numeric },
  },
  {
    id: 'for',
    header: 'Resolved for',
    accessorKey: 'resolvedFor',
    sortDescFirst: true,
    cell: ({ row }) => count(row.original.resolvedFor),
    meta: { cellClassName: numeric, columnClassName: 'hidden md:table-cell' },
  },
  {
    id: 'against',
    header: 'Resolved against',
    accessorKey: 'resolvedAgainst',
    sortDescFirst: true,
    cell: ({ row }) => count(row.original.resolvedAgainst),
    meta: { cellClassName: numeric, columnClassName: 'hidden md:table-cell' },
  },
  {
    id: 'gap',
    header: 'Average gap',
    accessorFn: row => row.averageGap ?? undefined,
    sortUndefined: 'last',
    cell: ({ row }) => duration(row.original.averageGap),
    meta: { cellClassName: numeric, columnClassName: 'hidden sm:table-cell' },
  },
  {
    id: 'longest',
    header: 'Longest gap',
    accessorFn: row => row.longestGap ?? undefined,
    sortUndefined: 'last',
    sortDescFirst: true,
    cell: ({ row }) => duration(row.original.longestGap),
    meta: { cellClassName: numeric, columnClassName: 'hidden sm:table-cell' },
  },
];

/**
 * Each chain's dispute games or assertions created over the last 30 days: how many, how many were contested and how
 * many have resolved for and against their claim, and the average and longest time between two, counting the time
 * since the latest. A shared factory's games get their own row, named for every chain they secure; a replaced factory's
 * row says until when it created games.
 */
export function ProofsTable({ rows, resetKey }: ProofsTableProps): JSX.Element {
  return (
    <Card
      title="Proofs posted"
      subtitle="Posted in the last 30 days. Resolved for: the proof stood"
      allowContentOverflow
    >
      <DataTable
        data={rows}
        columns={columns}
        pageSize={10}
        resetKey={resetKey}
        hideGlobalFilter
        hideColumnVisibility
        getRowId={row => `${proofsChainName(row)}-${row.kind}`}
        emptyMessage="No proofs from the picked chains in the last 30 days"
      />
    </Card>
  );
}
