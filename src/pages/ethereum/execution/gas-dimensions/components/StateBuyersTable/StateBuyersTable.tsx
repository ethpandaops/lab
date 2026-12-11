import type { JSX, ReactNode } from 'react';

import type { FctTransactionStateGasByAddressDaily } from '@/api/types.gen';
import { DataTable, type DataTableColumn } from '@/components/DataTable';
import { Alert } from '@/components/Feedback/Alert';
import { Card } from '@/components/Layout/Card';
import { RecipientCell } from '@/components/Ethereum/RecipientCell';
import { useContractOwners } from '@/pages/ethereum/execution/gas-profiler/hooks/useContractOwners';
import { currentUtcDate, formatDayLabel } from '@/utils/time';
import { formatBytes, formatShare } from '@/utils';
import { formatGasCompact } from '@/pages/ethereum/execution/gas-dimensions/utils/gas-dimensions';

const numeric = { cellClassName: 'tabular-nums whitespace-nowrap' };

/**
 * The recipients whose transactions paid the most state gas on one day: state gas, the bytes it paid for, their
 * transactions and senders, with the top recipient's share of `dayStateGas`, the state gas of every block that day.
 */
export function StateBuyersTable({
  day,
  dayStateGas,
  buyers,
  isLoading,
  error,
}: {
  day: string;
  dayStateGas: number | undefined;
  buyers: FctTransactionStateGasByAddressDaily[];
  isLoading: boolean;
  error: Error | null;
}): JSX.Element {
  const { data: owners } = useContractOwners({ addresses: buyers.map(b => b.to_address ?? '') });

  const columns: DataTableColumn<FctTransactionStateGasByAddressDaily>[] = [
    {
      id: 'recipient',
      header: 'Recipient',
      accessorKey: 'to_address',
      cell: ({ row }) => {
        const address = row.original.to_address ?? '';
        return <RecipientCell address={address} owner={owners[address]} />;
      },
      enableSorting: false,
    },
    {
      id: 'state_gas',
      header: 'State gas',
      accessorKey: 'state_gas_used',
      cell: ({ row }) => (
        <span title={(row.original.state_gas_used ?? 0).toLocaleString('en-US')}>
          {formatGasCompact(row.original.state_gas_used ?? 0)}
        </span>
      ),
      sortDescFirst: true,
      meta: { cellClassName: 'text-foreground tabular-nums whitespace-nowrap' },
    },
    {
      id: 'state_bytes',
      header: 'New state',
      accessorKey: 'state_bytes',
      cell: ({ row }) => formatBytes(row.original.state_bytes ?? 0),
      sortDescFirst: true,
      meta: numeric,
    },
    {
      id: 'transactions',
      header: 'Transactions',
      accessorKey: 'transaction_count',
      cell: ({ row }) => (row.original.transaction_count ?? 0).toLocaleString(),
      sortDescFirst: true,
      meta: numeric,
    },
    {
      id: 'senders',
      header: 'Senders',
      accessorKey: 'sender_count',
      cell: ({ row }) => (row.original.sender_count ?? 0).toLocaleString(),
      sortDescFirst: true,
      meta: { ...numeric, columnClassName: 'hidden md:table-cell' },
    },
  ];

  const top = buyers[0];
  const topShare = top && dayStateGas ? formatShare((top.state_gas_used ?? 0) / dayStateGas, 0) : null;
  const topName = (address: string): ReactNode => {
    const owner = owners[address];
    return (
      owner?.account_owner ||
      owner?.contract_name || <span className="font-mono">{`${address.slice(0, 10)}…${address.slice(-8)}`}</span>
    );
  };

  return (
    <Card
      title={`Top state gas recipients, ${formatDayLabel(day)}${day === currentUtcDate() ? ' so far' : ''}`}
      subtitle={
        top && topShare && !isLoading && !error ? (
          <>
            {top.to_address ? <>Transactions to {topName(top.to_address)}</> : 'Contract creations'} paid {topShare} of
            the day&apos;s state gas
          </>
        ) : undefined
      }
      allowContentOverflow
    >
      {error ? (
        <Alert variant="error" title="Could not load state gas by recipient" description={error.message} />
      ) : (
        <DataTable
          data={buyers}
          columns={columns}
          isLoading={isLoading}
          pageSize={10}
          hideGlobalFilter
          hideColumnVisibility
          getRowId={row => row.to_address ?? ''}
          emptyMessage="No transaction paid state gas on this day"
        />
      )}
    </Card>
  );
}
