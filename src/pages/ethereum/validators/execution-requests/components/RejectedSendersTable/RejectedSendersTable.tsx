import type { JSX } from 'react';

import { DataTable, type DataTableColumn } from '@/components/DataTable';
import { useNetwork } from '@/hooks/useNetwork';
import { TableCard } from '@/pages/ethereum/validators/components';
import {
  REQUEST_TYPE_SINGULAR,
  rejectionReasonLabel,
  type RejectedSender,
} from '@/pages/ethereum/validators/utils/execution-requests';

/**
 * Addresses whose withdrawal or consolidation requests didn't take effect, one row per sender, request type and
 * reason, most requests first.
 */
export function RejectedSendersTable({ senders }: { senders: RejectedSender[] }): JSX.Element {
  const { currentNetwork } = useNetwork();
  const explorer = currentNetwork?.service_urls?.explorer;

  const columns: DataTableColumn<RejectedSender>[] = [
    {
      id: 'sender',
      header: 'Sender',
      accessorKey: 'sourceAddress',
      cell: ({ row }) => {
        const address = row.original.sourceAddress;
        const short = `${address.slice(0, 8)}…${address.slice(-6)}`;
        return explorer ? (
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
      id: 'request',
      header: 'Request',
      accessorFn: row => REQUEST_TYPE_SINGULAR[row.requestType],
      meta: { columnClassName: 'hidden sm:table-cell' },
    },
    {
      id: 'reason',
      header: 'Reason',
      accessorFn: row => rejectionReasonLabel(row.rejectionReason),
      meta: { cellClassName: 'text-foreground' },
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
        pageSize={10}
        hideGlobalFilter
        hideColumnVisibility
        getRowId={s => `${s.sourceAddress}:${s.requestType}:${s.rejectionReason}`}
        emptyMessage="Every request in this range took effect"
      />
    </TableCard>
  );
}
