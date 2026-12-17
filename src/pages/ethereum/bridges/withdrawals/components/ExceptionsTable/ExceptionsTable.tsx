import type { JSX } from 'react';

import { DataTable, type DataTableColumn } from '@/components/DataTable';
import { Badge, type BadgeColor } from '@/components/Elements/Badge';
import { Card } from '@/components/Layout/Card';
import { formatEthValue, weiToEth } from '@/utils/ethereum';
import { formatDayLabel, toUtcDate } from '@/utils/time';
import { CLAIM_STATUS, chainName } from '@/pages/ethereum/bridges/utils/bridges';
import {
  EXCEPTION_NAMES,
  type ExceptionKind,
  type WithdrawalException,
} from '@/pages/ethereum/bridges/withdrawals/utils/withdrawals';

import type { ExceptionsTableProps, ProvenCellProps } from './ExceptionsTable.types';

const DASH = <span className="text-muted">-</span>;

/** The day of the latest proof, linking to its transaction */
function ProvenCell({ row }: ProvenCellProps): JSX.Element {
  const { last_proven_date_time: time, last_proof_transaction_hash: hash } = row.withdrawal;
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

const EXCEPTION_COLORS: Record<ExceptionKind, BadgeColor> = {
  not_sent: 'red',
  hash_mismatch: 'yellow',
  needs_reproof: 'blue',
  open_past_window: 'gray',
};

/** The withdrawal's ETH, unknown when Lab's decode of its data doesn't re-hash */
const ethValue = ({ kind, withdrawal }: WithdrawalException): number | undefined =>
  kind !== 'hash_mismatch' && withdrawal.withdrawal_value ? weiToEth(withdrawal.withdrawal_value) : undefined;

const columns: DataTableColumn<WithdrawalException>[] = [
  {
    id: 'issue',
    header: 'Issue',
    accessorFn: row => EXCEPTION_NAMES[row.kind],
    cell: ({ row }) => (
      <div className="flex flex-col gap-1">
        <Badge color={EXCEPTION_COLORS[row.original.kind]} variant="flat">
          {EXCEPTION_NAMES[row.original.kind]}
        </Badge>
        <span className="block text-xs text-muted sm:hidden">{chainName(row.original.withdrawal.chain)}</span>
        <span className="block text-xs sm:hidden">
          <ProvenCell row={row.original} />
        </span>
      </div>
    ),
    meta: { cellClassName: 'whitespace-nowrap' },
  },
  {
    id: 'chain',
    header: 'Chain',
    accessorFn: row => chainName(row.withdrawal.chain),
    meta: { cellClassName: 'whitespace-nowrap text-foreground', columnClassName: 'hidden sm:table-cell' },
  },
  {
    id: 'proven',
    header: 'Proven',
    accessorFn: row => row.withdrawal.last_proven_date_time,
    cell: ({ row }) => <ProvenCell row={row.original} />,
    meta: { cellClassName: 'whitespace-nowrap tabular-nums', columnClassName: 'hidden sm:table-cell' },
  },
  {
    id: 'value',
    header: 'ETH',
    accessorFn: ethValue,
    sortUndefined: 'last',
    sortDescFirst: true,
    cell: ({ row }) => {
      const eth = ethValue(row.original);
      return eth === undefined ? DASH : formatEthValue(eth);
    },
    meta: { cellClassName: 'whitespace-nowrap tabular-nums' },
  },
  {
    id: 'game',
    header: 'Game status',
    accessorFn: row => row.withdrawal.latest_proof_dispute_game_status ?? undefined,
    sortUndefined: 'last',
    cell: ({ row }) => {
      const status = CLAIM_STATUS[row.original.withdrawal.latest_proof_dispute_game_status ?? ''];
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

/**
 * Open withdrawals proven in the last 30 days that need a look, one row each:
 * - proven with no matching message on L2;
 * - proven with data Lab's decode can't re-hash to the withdrawal, so its value is unknown;
 * - proven against a contract the chain no longer uses, so it must be proven again;
 * - past the proof maturity delay with its game won by the defender, and not finalized.
 * Each shows the status of the dispute game its latest proof points at.
 */
export function ExceptionsTable({ rows, unlisted }: ExceptionsTableProps): JSX.Element {
  return (
    <Card
      title="Needs a look"
      subtitle={`Open withdrawals proven in the last 30 days that fail a check, need a new proof, or matured and aren't finalized${
        unlisted === undefined ? '' : `. Not listed: ${unlisted.toLocaleString('en-US')} with no matching L2 message`
      }`}
      allowContentOverflow
    >
      <DataTable
        data={rows}
        columns={columns}
        pageSize={10}
        hideGlobalFilter
        hideColumnVisibility
        getRowId={row => `${row.withdrawal.chain}-${row.withdrawal.withdrawal_hash}`}
        emptyMessage={unlisted ? 'Nothing else to list in the last 30 days' : 'Nothing to flag in the last 30 days'}
      />
    </Card>
  );
}
