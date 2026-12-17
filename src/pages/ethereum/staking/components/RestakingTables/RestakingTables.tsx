import type { JSX } from 'react';

import type { DimEigenlayerOperator } from '@/api/types.gen';
import { DataTable, type DataTableColumn } from '@/components/DataTable';
import type { Slashing } from '@/pages/ethereum/staking/utils/restaking';
import { formatCount } from '@/pages/ethereum/staking/utils/staking';

import { AddressLink } from '@/pages/ethereum/staking/components/AddressLink';
import type { OperatorsTableProps, SlashingsTableProps } from './RestakingTables.types';

const HIDE_SM = 'hidden sm:table-cell';

const operatorColumns: DataTableColumn<DimEigenlayerOperator>[] = [
  {
    id: 'operator',
    header: 'Operator',
    accessorFn: o => o.operator,
    enableSorting: false,
    cell: ({ row }) => <AddressLink value={row.original.operator ?? ''} />,
  },
  {
    id: 'validators',
    header: 'Validators',
    accessorFn: o => o.restaked_validator_count ?? 0,
    cell: ({ row }) => formatCount(row.original.restaked_validator_count),
    meta: { cellClassName: 'tabular-nums' },
  },
  {
    id: 'stakers',
    header: 'Stakers',
    accessorFn: o => o.delegated_staker_count ?? 0,
    cell: ({ row }) => formatCount(row.original.delegated_staker_count),
    meta: { cellClassName: 'tabular-nums' },
  },
  {
    id: 'operatorSets',
    header: 'Operator sets',
    accessorFn: o => o.operator_set_count ?? 0,
    cell: ({ row }) => formatCount(row.original.operator_set_count),
    meta: { columnClassName: HIDE_SM, cellClassName: 'tabular-nums' },
  },
  {
    id: 'slashings',
    header: 'Slashings',
    accessorFn: o => o.slashing_count ?? 0,
    cell: ({ row }) => formatCount(row.original.slashing_count),
    meta: { columnClassName: HIDE_SM, cellClassName: 'tabular-nums' },
  },
];

/** EigenLayer operators, most restaked validators first, searchable by address */
export function OperatorsTable({ operators }: OperatorsTableProps): JSX.Element {
  return (
    <DataTable
      data={operators}
      columns={operatorColumns}
      getRowId={o => o.operator ?? ''}
      pageSize={10}
      hideColumnVisibility
    />
  );
}

const slashingColumns: DataTableColumn<Slashing>[] = [
  {
    id: 'time',
    header: 'Date',
    accessorKey: 'time',
    cell: ({ row }) => new Date(row.original.time * 1000).toISOString().slice(0, 10),
    meta: { cellClassName: 'tabular-nums whitespace-nowrap' },
  },
  {
    id: 'operator',
    header: 'Operator',
    enableSorting: false,
    cell: ({ row }) => <AddressLink value={row.original.operator} />,
  },
  {
    id: 'avs',
    header: 'AVS',
    enableSorting: false,
    cell: ({ row }) => <AddressLink value={row.original.avs} />,
  },
  {
    id: 'description',
    header: 'Reason given',
    enableSorting: false,
    cell: ({ row }) => row.original.description || <span className="text-muted">-</span>,
    meta: { columnClassName: HIDE_SM },
  },
  {
    id: 'tx',
    header: 'Transaction',
    enableSorting: false,
    cell: ({ row }) => <AddressLink value={row.original.transactionHash} kind="tx" />,
    meta: { columnClassName: HIDE_SM },
  },
];

/** Every operator slashing, newest first */
export function SlashingsTable({ slashings }: SlashingsTableProps): JSX.Element {
  return (
    <DataTable
      data={slashings}
      columns={slashingColumns}
      getRowId={s => s.key}
      pageSize={10}
      hideColumnVisibility
      hideGlobalFilter
    />
  );
}
