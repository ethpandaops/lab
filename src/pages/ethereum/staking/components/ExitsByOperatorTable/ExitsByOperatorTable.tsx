import type { JSX } from 'react';

import { DataTable, type DataTableColumn } from '@/components/DataTable';
import type { LidoOperatorExits } from '@/pages/ethereum/staking/utils/lido-exits';
import { formatWait } from '@/pages/ethereum/staking/utils/staking';

import type { ExitsByOperatorTableProps } from './ExitsByOperatorTable.types';

const DASH = <span className="text-muted">-</span>;

/** Lido's staking router modules by id */
const LIDO_MODULES: Record<number, string> = {
  1: 'Curated',
  2: 'Simple DVT',
  3: 'Community Staking',
  4: 'Curated v2',
  5: 'Community Staking 0x02',
};
const moduleName = (id: number): string => LIDO_MODULES[id] ?? `Module ${id}`;

const columns: DataTableColumn<LidoOperatorExits>[] = [
  {
    id: 'operator',
    header: 'Operator',
    accessorFn: r => r.name ?? `Operator ${r.operatorId}`,
    cell: ({ row }) => (
      <div className="flex flex-col">
        <span className="text-foreground">{row.original.name ?? `Operator ${row.original.operatorId}`}</span>
        <span className="text-xs text-muted">{moduleName(row.original.moduleId)}</span>
      </div>
    ),
  },
  {
    id: 'requests',
    header: 'Requests',
    accessorKey: 'requests',
    cell: ({ row }) => row.original.requests.toLocaleString('en-US'),
    meta: { cellClassName: 'tabular-nums' },
  },
  {
    id: 'exits',
    header: 'Exits',
    accessorKey: 'exits',
    cell: ({ row }) => row.original.exits.toLocaleString('en-US'),
    meta: { columnClassName: 'hidden sm:table-cell', cellClassName: 'tabular-nums' },
  },
  {
    id: 'median',
    header: 'Median to exit',
    accessorFn: r => r.medianSeconds ?? undefined,
    sortUndefined: 'last',
    cell: ({ row }) => (row.original.medianSeconds === null ? DASH : formatWait(row.original.medianSeconds)),
    meta: { cellClassName: 'tabular-nums whitespace-nowrap' },
  },
  {
    id: 'longest',
    header: 'Longest',
    accessorFn: r => r.longestSeconds ?? undefined,
    sortUndefined: 'last',
    cell: ({ row }) => (row.original.longestSeconds === null ? DASH : formatWait(row.original.longestSeconds)),
    meta: { columnClassName: 'hidden sm:table-cell', cellClassName: 'tabular-nums whitespace-nowrap' },
  },
];

/** Lido node operators asked to exit validators, with how long their exits took after the request */
export function ExitsByOperatorTable({ operators }: ExitsByOperatorTableProps): JSX.Element {
  return (
    <DataTable
      data={operators}
      columns={columns}
      getRowId={r => r.key}
      pageSize={10}
      hideColumnVisibility
      hideGlobalFilter
    />
  );
}
