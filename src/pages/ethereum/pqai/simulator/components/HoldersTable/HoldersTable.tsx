import type { JSX } from 'react';

import { DataTable, type DataTableColumn } from '@/components/DataTable';
import { HolderName } from '@/pages/ethereum/pqai/orbit/components/HolderName';
import { THRESHOLDS } from '@/pages/ethereum/pqai/orbit/constants';
import { percent } from '@/pages/ethereum/pqai/orbit/utils/format';

import { RunStrip } from '@/pages/ethereum/pqai/simulator/components/RunStrip';
import type { HolderRow, HoldersTableProps } from './HoldersTable.types';

/**
 * Holders side by side on one scale: every run as a tick, the middle run, today, and how often each is in the smallest
 * group that passes a threshold.
 */
export function HoldersTable({ rows, names, hasPinned, certain, max }: HoldersTableProps): JSX.Element {
  const columns: DataTableColumn<HolderRow>[] = [
    {
      id: 'holder',
      header: 'Holder',
      enableSorting: false,
      cell: ({ row }) => (
        <span className="flex items-center gap-2">
          <span className="size-2.5 shrink-0 rounded-2xs" style={{ backgroundColor: row.original.color }} />
          <HolderName id={row.original.id} names={names} />
        </span>
      ),
      meta: { cellClassName: 'text-foreground whitespace-nowrap' },
    },
    {
      id: 'runs',
      header: 'Share of the core',
      enableSorting: false,
      cell: ({ row }) => (
        <div className="w-28 sm:w-36 2xl:w-80">
          <RunStrip
            values={row.original.runs}
            median={row.original.share.median}
            today={row.original.today}
            pinned={row.original.pinned}
            max={max}
            color={row.original.color}
          />
        </div>
      ),
    },
    {
      id: 'share',
      header: certain ? 'Every run' : 'Middle, 9 in 10',
      accessorFn: row => row.share.median,
      cell: ({ row }) => (
        <span className="flex flex-col">
          <span className="font-semibold text-foreground">{percent(row.original.share.median)}</span>
          {!certain && (
            <span className="text-xs">
              {percent(row.original.share.low, 0)} to {percent(row.original.share.high, 0)}
            </span>
          )}
        </span>
      ),
      meta: { cellClassName: 'tabular-nums whitespace-nowrap' },
    },
    ...(hasPinned
      ? [
          {
            id: 'pinned',
            header: 'Pinned',
            accessorFn: (row: HolderRow) => row.pinned ?? 0,
            cell: ({ row }) => percent(row.original.pinned ?? 0),
            meta: { cellClassName: 'tabular-nums' },
          } satisfies DataTableColumn<HolderRow>,
        ]
      : []),
    {
      id: 'today',
      header: 'Today',
      accessorFn: row => row.today,
      cell: ({ row }) => percent(row.original.today),
      meta: { cellClassName: 'tabular-nums' },
    },
    ...THRESHOLDS.map(
      (t, i): DataTableColumn<HolderRow> => ({
        id: t.id,
        header: `Needed for ${t.label}`,
        accessorFn: row => row.passing[i] ?? 0,
        cell: ({ row }) => {
          const runs = row.original.passing[i] ?? 0;
          return (
            <span className={runs === 0 ? 'text-muted' : 'text-foreground'}>
              {runs} {runs === 1 ? 'run' : 'runs'}
            </span>
          );
        },
        meta: { cellClassName: 'tabular-nums' },
      })
    ),
  ];

  return (
    <DataTable
      data={rows}
      columns={columns}
      pageSize={10}
      density="comfortable"
      scrollCue
      hideGlobalFilter
      hideColumnVisibility
      getRowId={row => row.id}
    />
  );
}
