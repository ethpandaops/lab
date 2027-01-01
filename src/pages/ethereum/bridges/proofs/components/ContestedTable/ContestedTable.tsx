import type { JSX } from 'react';

import { DataTable, type DataTableColumn } from '@/components/DataTable';
import { Badge } from '@/components/Elements/Badge';
import { Card } from '@/components/Layout/Card';
import { truncateAddress } from '@/utils/ethereum';
import { formatDayLabel, toUtcDate } from '@/utils/time';
import { CLAIM_STATUS, proofKindName, proofsChainName, type Claim } from '@/pages/ethereum/bridges/utils/bridges';
import { ChainNames } from '@/pages/ethereum/bridges/components/ChainName';

import type { ClaimLinkProps, ContestedTableProps } from './ContestedTable.types';

/** A game's address or an assertion's transaction on Etherscan */
function ClaimLink({ claim }: ClaimLinkProps): JSX.Element {
  const href =
    claim.kind === 'dispute_game'
      ? `https://etherscan.io/address/${claim.id}`
      : claim.transactionHash && `https://etherscan.io/tx/${claim.transactionHash}`;
  if (!href) return <span className="font-mono">{truncateAddress(claim.id)}</span>;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="font-mono text-primary hover:underline"
      title={`${proofKindName(claim.kind)} ${claim.id}`}
    >
      {truncateAddress(claim.id)}
    </a>
  );
}

const columns: DataTableColumn<Claim>[] = [
  {
    id: 'chain',
    header: 'Chain',
    accessorFn: proofsChainName,
    cell: ({ row }) => <ChainNames chains={[row.original.chain, ...row.original.sharedWith]} />,
    meta: { cellClassName: 'text-foreground whitespace-normal', columnClassName: 'hidden sm:table-cell' },
  },
  {
    id: 'claim',
    header: 'Game or assertion',
    enableSorting: false,
    cell: ({ row }) => (
      <>
        <ClaimLink claim={row.original} />
        <div className="mt-0.5 text-xs text-muted sm:hidden">
          <ChainNames chains={[row.original.chain, ...row.original.sharedWith]} size={14} />
        </div>
      </>
    ),
    meta: { cellClassName: 'whitespace-normal' },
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
    meta: { cellClassName: 'tabular-nums', columnClassName: 'hidden sm:table-cell' },
  },
  {
    id: 'status',
    header: 'Status',
    accessorKey: 'status',
    cell: ({ row }) => {
      const status = CLAIM_STATUS[row.original.status] ?? { label: row.original.status, color: 'gray' as const };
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
export function ContestedTable({ rows, resetKey }: ContestedTableProps): JSX.Element {
  return (
    <Card title="Contested" subtitle="Last 30 days" allowContentOverflow>
      <DataTable
        data={rows}
        columns={columns}
        pageSize={10}
        resetKey={resetKey}
        hideGlobalFilter
        hideColumnVisibility
        getRowId={row => `${row.chain}-${row.id}`}
        emptyMessage="No contested games or assertions in the last 30 days"
      />
    </Card>
  );
}
