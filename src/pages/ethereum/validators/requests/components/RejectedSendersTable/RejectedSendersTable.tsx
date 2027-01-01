import type { JSX } from 'react';

import { DataTable, type DataTableColumn } from '@/components/DataTable';
import { useNetwork } from '@/hooks/useNetwork';
import { TableCard } from '@/pages/ethereum/validators/components';
import { REQUEST_TYPE_LABELS } from '@/pages/ethereum/validators/requests/constants';
import { rejectionReasonLabel, type RejectedSender } from '@/pages/ethereum/validators/utils/execution-requests';

/**
 * Who sent the requests that didn't take effect, one row per sender, request type and reason, most requests first.
 * Deposits don't name a sender, so theirs shows the withdrawal credentials.
 */
export function RejectedSendersTable({
  senders,
  isLoading,
}: {
  senders: RejectedSender[];
  isLoading: boolean;
}): JSX.Element {
  const { currentNetwork } = useNetwork();
  const explorer = currentNetwork?.service_urls?.explorer;

  const columns: DataTableColumn<RejectedSender>[] = [
    {
      id: 'sender',
      header: 'Sender',
      accessorKey: 'sender',
      cell: ({ row }) => {
        const address = row.original.sender;
        const short = `${address.slice(0, 8)}…${address.slice(-6)}`;
        return explorer && row.original.requestType !== 'deposit' ? (
          <a
            href={`${explorer}/address/${address}`}
            target="_blank"
            rel="noopener noreferrer"
            className="font-mono hover:text-primary"
            title={address}
          >
            {short}
          </a>
        ) : (
          <span className="font-mono" title={address}>
            {short}
          </span>
        );
      },
      meta: { cellClassName: 'text-foreground' },
    },
    {
      id: 'type',
      header: 'Request',
      accessorFn: row => REQUEST_TYPE_LABELS[row.requestType],
      meta: { cellClassName: 'text-foreground' },
    },
    {
      id: 'reason',
      header: 'Reason',
      accessorFn: row => rejectionReasonLabel(row.rejectionReason),
      meta: { cellClassName: 'text-foreground whitespace-normal!' },
    },
    {
      id: 'requests',
      header: 'Requests',
      accessorKey: 'requests',
      cell: ({ row }) => row.original.requests.toLocaleString(),
      sortDescFirst: true,
      meta: { cellClassName: 'text-foreground tabular-nums' },
    },
    {
      id: 'validators',
      header: 'Validators',
      accessorKey: 'validators',
      cell: ({ row }) => row.original.validators.toLocaleString(),
      sortDescFirst: true,
      meta: { cellClassName: 'tabular-nums', columnClassName: 'hidden md:table-cell' },
    },
  ];

  return (
    <TableCard title="Senders of requests that didn't take effect">
      <DataTable
        data={senders}
        columns={columns}
        isLoading={isLoading}
        pageSize={10}
        hideGlobalFilter
        hideColumnVisibility
        getRowId={s => `${s.sender}:${s.requestType}:${s.rejectionReason}`}
        emptyMessage="None in this range"
      />
    </TableCard>
  );
}
