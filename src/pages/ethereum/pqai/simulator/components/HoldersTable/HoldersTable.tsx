import type { JSX } from 'react';

import { DataTable, type DataTableColumn } from '@/components/DataTable';
import { HolderName } from '@/pages/ethereum/pqai/orbit/components/HolderName';
import { THRESHOLDS } from '@/pages/ethereum/pqai/orbit/constants';
import { isAggregate } from '@/pages/ethereum/pqai/orbit/utils/core';
import { percent } from '@/pages/ethereum/pqai/orbit/utils/format';

import { RunStrip } from '@/pages/ethereum/pqai/simulator/components/RunStrip';
import type { HolderRow, HoldersTableProps } from './HoldersTable.types';

const count = (n: number): string => Math.round(n).toLocaleString('en-US');

/**
 * Holders side by side on one scale: every run as a tick, the middle run, today, and how often each is in the smallest
 * group that passes a threshold.
 */
export function HoldersTable({ rows, names, title, hasPinned, certain, max }: HoldersTableProps): JSX.Element {
  const columns: DataTableColumn<HolderRow>[] = [
    {
      id: 'holder',
      header: title,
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
        <div className="w-28 sm:w-32 2xl:w-72">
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
      header: certain ? 'Every run' : 'Middle run and range',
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
      header: 'Core today',
      accessorFn: row => row.today,
      cell: ({ row }) => percent(row.original.today),
      meta: { cellClassName: 'tabular-nums' },
    },
    {
      id: 'validators',
      header: 'Validators',
      accessorFn: row => row.validators?.median ?? 0,
      cell: ({ row }) => {
        const { validators, validatorsToday } = row.original;
        return (
          <span className="flex flex-col">
            <span className="text-foreground">{validators ? count(validators.median) : '-'}</span>
            <span className="text-xs">{validatorsToday === null ? '' : `${count(validatorsToday)} today`}</span>
          </span>
        );
      },
      meta: { cellClassName: 'tabular-nums whitespace-nowrap' },
    },
    {
      id: 'passing',
      header: `Runs where it’s needed for ${THRESHOLDS.map(t => t.label).join(', ')}`,
      accessorFn: row => row.passing[0] ?? 0,
      cell: ({ row }) => (
        <dl className="grid w-36 grid-cols-3">
          {THRESHOLDS.map((t, i) => {
            const runs = isAggregate(row.original.id) ? null : (row.original.passing[i] ?? 0);
            return (
              <div key={t.id}>
                <dt className="sr-only">{t.label}</dt>
                <dd className={runs ? 'text-foreground' : 'text-muted'}>{runs === null ? '-' : count(runs)}</dd>
              </div>
            );
          })}
        </dl>
      ),
      meta: { cellClassName: 'tabular-nums' },
    },
  ];

  return (
    <DataTable
      data={rows}
      columns={columns}
      pageSize={10}
      resetKey={title}
      density="comfortable"
      scrollCue
      hideGlobalFilter
      hideColumnVisibility
      getRowId={row => row.id}
    />
  );
}
