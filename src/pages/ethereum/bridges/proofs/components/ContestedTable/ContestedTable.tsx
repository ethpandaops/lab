import type { JSX } from 'react';

import { DataTable, type DataTableColumn } from '@/components/DataTable';
import { Badge, type BadgeColor } from '@/components/Elements/Badge';
import { Card } from '@/components/Layout/Card';
import { truncateAddress } from '@/utils/ethereum';
import { formatDayLabel, toUtcDate } from '@/utils/time';
import { chainName, proofKindName } from '@/pages/ethereum/bridges/utils/bridges';
import type { ContestedClaim } from '@/pages/ethereum/bridges/proofs/utils/proofs';

import type { ContestedTableProps } from './ContestedTable.types';

const STATUS: Record<string, { label: string; color: BadgeColor }> = {
  in_progress: { label: 'In progress', color: 'blue' },
  challenger_wins: { label: 'Challenger won', color: 'red' },
  defender_wins: { label: 'Defender won', color: 'green' },
  pending: { label: 'Pending', color: 'blue' },
  confirmed: { label: 'Confirmed', color: 'green' },
  rejected: { label: 'Rejected', color: 'red' },
  superseded: { label: 'Superseded', color: 'gray' },
};

const columns: DataTableColumn<ContestedClaim>[] = [
  {
    id: 'chain',
    header: 'Chain',
    accessorFn: row => [row.chain, ...row.sharedWith].map(chainName).join(' + '),
    meta: { cellClassName: 'text-foreground' },
  },
  {
    id: 'claim',
    header: 'Game or assertion',
    enableSorting: false,
    cell: ({ row }) =>
      row.original.kind === 'dispute_game' ? (
        <a
          href={`https://etherscan.io/address/${row.original.address}`}
          target="_blank"
          rel="noopener noreferrer"
          className="font-mono text-primary hover:underline"
          title={`${proofKindName(row.original.kind)} ${row.original.address}`}
        >
          {truncateAddress(row.original.address)}
        </a>
      ) : row.original.transactionHash ? (
        <a
          href={`https://etherscan.io/tx/${row.original.transactionHash}`}
          target="_blank"
          rel="noopener noreferrer"
          className="font-mono text-primary hover:underline"
          title={`${proofKindName(row.original.kind)} ${row.original.address}`}
        >
          {truncateAddress(row.original.address)}
        </a>
      ) : (
        <span className="font-mono">{truncateAddress(row.original.address)}</span>
      ),
  },
  {
    id: 'created',
    header: 'Created',
    accessorKey: 'created',
    sortDescFirst: true,
    cell: ({ row }) => formatDayLabel(toUtcDate(row.original.created)),
    meta: { cellClassName: 'whitespace-nowrap tabular-nums', columnClassName: 'hidden sm:table-cell' },
  },
  {
    id: 'challenges',
    header: 'Moves or rivals',
    accessorKey: 'challenges',
    sortDescFirst: true,
    meta: { cellClassName: 'tabular-nums text-right', columnClassName: 'hidden sm:table-cell' },
  },
  {
    id: 'status',
    header: 'Status',
    accessorKey: 'status',
    cell: ({ row }) => {
      const status = STATUS[row.original.status] ?? { label: row.original.status, color: 'gray' as const };
      return (
        <Badge color={status.color} variant="flat">
          {status.label}
        </Badge>
      );
    },
    meta: { cellClassName: 'whitespace-nowrap' },
  },
];

/** Dispute games someone moved against and Arbitrum assertions with a rival or a rejection, newest first */
export function ContestedTable({ rows }: ContestedTableProps): JSX.Element {
  return (
    <Card title="Contested" subtitle="Last 30 days" allowContentOverflow>
      <DataTable
        data={rows}
        columns={columns}
        pageSize={10}
        hideGlobalFilter
        hideColumnVisibility
        getRowId={row => `${row.chain}-${row.address}`}
        emptyMessage="No contested games or assertions in the last 30 days"
      />
    </Card>
  );
}
