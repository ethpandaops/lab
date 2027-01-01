import { useState, type JSX } from 'react';

import { DataTable, type DataTableColumn } from '@/components/DataTable';
import { PanelNote } from '@/components/Overlays/PanelNote';
import { useNetwork } from '@/hooks/useNetwork';
import { TableCard } from '@/pages/ethereum/validators/components';
import { REQUEST_TYPE_LABELS } from '@/pages/ethereum/validators/requests/constants';
import { rejectionReasonLabel, type RejectedSender } from '@/pages/ethereum/validators/utils/execution-requests';

/** An address, or a deposit's withdrawal credentials, short enough for a phone and linked when the explorer has it */
function Address({ address, explorer }: { address: string; explorer?: string }): JSX.Element {
  const short = `${address.slice(0, 6)}…${address.slice(-4)}`;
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
}

/** The contract the sender went through, or how many, which opens the list of them. Nothing when it used none */
function Via({
  sender,
  sources,
  explorer,
}: Pick<RejectedSender, 'sender' | 'sources'> & { explorer?: string }): JSX.Element | null {
  const [isOpen, setIsOpen] = useState(false);
  const contracts = sources.filter(([address]) => address !== sender);
  const [contract] = contracts;
  if (!contract) return null;
  return (
    <div className="text-xs/4 text-muted">
      {sources.length === 1 ? (
        <>
          via <Address address={contract[0]} explorer={explorer} />
        </>
      ) : (
        <button
          type="button"
          aria-expanded={isOpen}
          onClick={() => setIsOpen(!isOpen)}
          className="relative cursor-pointer rounded-xs underline decoration-foreground-60 decoration-dotted underline-offset-4 before:absolute before:-inset-x-1 before:-inset-y-2 hover:text-foreground focus:outline-hidden focus-visible:ring-2 focus-visible:ring-foreground"
        >
          via {contracts.length} {contracts.length === 1 ? 'contract' : 'contracts'}
        </button>
      )}
      {isOpen && (
        <ul className="mt-1.5 flex max-h-38 flex-col gap-0.5 overflow-y-auto">
          {sources.map(([address, requests]) => (
            <li key={address} className="flex gap-2">
              <Address address={address} explorer={explorer} />
              <span className="text-foreground tabular-nums">{requests.toLocaleString('en-US')}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function SendersNote(): JSX.Element {
  return (
    <PanelNote
      about="the sender"
      steps={[
        { key: 'account', text: 'The sender is the account that signed the transaction.' },
        { key: 'via', text: '"via" is the contract it went through, if it used one. Several open as a list.' },
        { key: 'match', text: 'The request contracts work in order, so we can match each request to its transaction.' },
      ]}
      doubts={[
        {
          question: "What if the account isn't known?",
          answer: 'You see the address the request came from, which can be a contract.',
        },
        {
          question: 'And deposits?',
          answer: 'They show the withdrawal credentials, which say whose stake it is.',
        },
      ]}
    />
  );
}

/**
 * Who sent the requests that didn't take effect, one row per sender, request type and reason, most requests first.
 * Deposits don't name a sender, so theirs shows the withdrawal credentials.
 */
export function RejectedSendersTable({
  senders,
  resetKey,
  isLoading,
}: {
  senders: RejectedSender[];
  /** Changes with what the rows were picked by, which sends the table back to its first page */
  resetKey?: string;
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
        const { sender, sources, requestType, rejectionReason } = row.original;
        return (
          <>
            <Address address={sender} explorer={requestType === 'deposit' ? undefined : explorer} />
            <Via sender={sender} sources={sources} explorer={explorer} />
            {/* A phone has no room for columns of these next to the count */}
            <p className="mt-1 whitespace-normal text-muted sm:hidden">
              <span className="text-foreground">{REQUEST_TYPE_LABELS[requestType]}</span> ·{' '}
              {rejectionReasonLabel(rejectionReason)}
            </p>
          </>
        );
      },
      meta: { cellClassName: 'text-foreground' },
    },
    {
      id: 'type',
      header: 'Request',
      accessorFn: row => REQUEST_TYPE_LABELS[row.requestType],
      meta: { cellClassName: 'text-foreground', columnClassName: 'hidden sm:table-cell' },
    },
    {
      id: 'reason',
      header: 'Reason',
      accessorFn: row => rejectionReasonLabel(row.rejectionReason),
      meta: { cellClassName: 'text-foreground whitespace-normal!', columnClassName: 'hidden sm:table-cell' },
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
      title={
        <span className="flex items-center gap-1.5">
          Senders of requests that didn&apos;t take effect
          <SendersNote />
        </span>
      }
    >
      <DataTable
        data={senders}
        columns={columns}
        isLoading={isLoading}
        pageSize={10}
        resetKey={resetKey}
        hideGlobalFilter
        hideColumnVisibility
        getRowId={s => `${s.sender}:${s.requestType}:${s.rejectionReason}`}
        emptyMessage="None in this range"
      />
    </TableCard>
  );
}
