import type { JSX } from 'react';

import { DataTable, type DataTableColumn } from '@/components/DataTable';
import { useNetwork } from '@/hooks/useNetwork';
import { TableCard } from '@/pages/ethereum/validators/components';
import { REQUEST_TYPE_TABS } from '@/pages/ethereum/consensus/validator-requests/constants';
import {
  rejectionReasonLabel,
  type RejectedSender,
  type RequestType,
} from '@/pages/ethereum/validators/utils/execution-requests';

/**
 * Who sent the requests of one type that didn't take effect, one row per sender and reason, most requests first.
 * Deposits don't name a sender, so theirs lists withdrawal credentials.
 */
export function RejectedSendersTable({
  type,
  senders,
  isLoading,
}: {
  type: RequestType;
  /** Senders of `type` requests */
  senders: RejectedSender[];
  isLoading: boolean;
}): JSX.Element {
  const { currentNetwork } = useNetwork();
  const isDeposit = type === 'deposit';
  const explorer = isDeposit ? undefined : currentNetwork?.service_urls?.explorer;

  const columns: DataTableColumn<RejectedSender>[] = [
    {
      id: 'sender',
      header: isDeposit ? 'Withdrawal credentials' : 'Sender',
      accessorKey: 'sender',
      cell: ({ row }) => {
        const address = row.original.sender;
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
    <TableCard
      title={`${isDeposit ? 'Withdrawal credentials' : 'Senders'} of ${REQUEST_TYPE_TABS[type].label.toLowerCase()} that didn't take effect`}
    >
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
