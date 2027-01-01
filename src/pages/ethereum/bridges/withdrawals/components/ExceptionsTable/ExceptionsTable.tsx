import type { JSX } from 'react';

import type { FctOpWithdrawal } from '@/api/types.gen';
import { DataTable, type DataTableColumn } from '@/components/DataTable';
import { Badge } from '@/components/Elements/Badge';
import { Card } from '@/components/Layout/Card';
import { formatEthValue, weiToEth } from '@/utils/ethereum';
import { formatDayLabel, toUtcDate } from '@/utils/time';
import { CLAIM_STATUS, chainName } from '@/pages/ethereum/bridges/utils/bridges';
import { ChainName } from '@/pages/ethereum/bridges/components/ChainName';

import type { ExceptionsTableProps, ProvenCellProps } from './ExceptionsTable.types';

const DASH = <span className="text-muted">-</span>;

/** The day of the latest proof, linking to its transaction */
function ProvenCell({ withdrawal }: ProvenCellProps): JSX.Element {
  const { last_proven_date_time: time, last_proof_transaction_hash: hash } = withdrawal;
  if (!time) return DASH;
  const day = formatDayLabel(toUtcDate(time));
  return hash ? (
    <a
      href={`https://etherscan.io/tx/${hash}`}
      target="_blank"
      rel="noopener noreferrer"
      className="text-primary hover:underline"
    >
      {day}
    </a>
  ) : (
    <>{day}</>
  );
}

const columns: DataTableColumn<FctOpWithdrawal>[] = [
  {
    id: 'chain',
    header: 'Chain',
    accessorFn: row => chainName(row.chain),
    cell: ({ row }) => (
      <>
        <ChainName chain={row.original.chain} />
        <span className="block text-xs sm:hidden">
          <ProvenCell withdrawal={row.original} />
        </span>
      </>
    ),
    meta: { cellClassName: 'whitespace-nowrap text-foreground' },
  },
  {
    id: 'proven',
    header: 'Proven',
    accessorFn: row => row.last_proven_date_time,
    cell: ({ row }) => <ProvenCell withdrawal={row.original} />,
    meta: { cellClassName: 'whitespace-nowrap tabular-nums', columnClassName: 'hidden sm:table-cell' },
  },
  {
    id: 'value',
    header: 'ETH',
    accessorFn: row => (row.withdrawal_value ? weiToEth(row.withdrawal_value) : undefined),
    sortUndefined: 'last',
    sortDescFirst: true,
    cell: ({ row }) => (row.original.withdrawal_value ? formatEthValue(weiToEth(row.original.withdrawal_value)) : DASH),
    meta: { cellClassName: 'whitespace-nowrap tabular-nums' },
  },
  {
    id: 'game',
    header: 'Game status',
    accessorFn: row => row.latest_proof_dispute_game_status ?? undefined,
    sortUndefined: 'last',
    cell: ({ row }) => {
      const status = CLAIM_STATUS[row.original.latest_proof_dispute_game_status ?? ''];
      return status ? (
        <Badge color={status.color} variant="flat">
          {status.label}
        </Badge>
      ) : (
        DASH
      );
    },
    meta: { cellClassName: 'whitespace-normal' },
  },
];

/** With a state column, the ETH and game status columns give way on phones */
const phoneHidden = (column: DataTableColumn<FctOpWithdrawal>): DataTableColumn<FctOpWithdrawal> => ({
  ...column,
  meta: { ...column.meta, columnClassName: 'hidden sm:table-cell' },
});

/** A list of open OP Stack withdrawals, oldest proof first, with the status of the dispute game behind the claim shown */
export function ExceptionsTable({
  rows,
  resetKey,
  title,
  subtitle,
  emptyMessage,
  state,
  hideGame,
}: ExceptionsTableProps): JSX.Element {
  const stateColumn: DataTableColumn<FctOpWithdrawal> | undefined = state && {
    id: 'state',
    header: 'State',
    accessorFn: row => state(row)?.label,
    cell: ({ row }) => {
      const shown = state(row.original);
      return shown ? (
        <Badge color={shown.color} variant="flat">
          {shown.label}
        </Badge>
      ) : (
        DASH
      );
    },
    meta: { cellClassName: 'whitespace-normal' },
  };
  return (
    <Card title={title} subtitle={subtitle} allowContentOverflow>
      <DataTable
        data={rows}
        columns={
          stateColumn
            ? [
                columns[0] as DataTableColumn<FctOpWithdrawal>,
                stateColumn,
                ...columns.slice(1).filter(column => column.id === 'proven'),
                ...columns
                  .slice(1)
                  .filter(column => column.id !== 'proven' && !(hideGame && column.id === 'game'))
                  .map(phoneHidden),
              ]
            : columns
        }
        pageSize={10}
        resetKey={resetKey}
        hideGlobalFilter
        hideColumnVisibility
        getRowId={row => `${row.chain}-${row.withdrawal_hash}`}
        emptyMessage={emptyMessage}
      />
    </Card>
  );
}
