import { useState, type JSX, type ReactNode } from 'react';

import { DataTable, type DataTableColumn } from '@/components/DataTable';
import { RecipientCell } from '@/components/Ethereum/RecipientCell';
import { useContractOwners } from '@/pages/ethereum/execution/gas-profiler/hooks/useContractOwners';
import type { FailingRecipient } from '@/pages/ethereum/execution/repricing/utils/repricing';
import { TableCard, TableSearch } from '@/pages/ethereum/validators/components';

const DASH = <span className="text-muted">-</span>;
const PAGE_SIZE = 10;
/** Recipients whose owner names are looked up, the top of the ranking */
const OWNER_LOOKUPS = 150;
const count = (value: number): JSX.Element | string => (value === 0 ? DASH : value.toLocaleString());
const numeric = { cellClassName: 'tabular-nums whitespace-nowrap' };
const perDay = (value: number): string => value.toLocaleString('en-US', { maximumFractionDigits: value < 10 ? 1 : 0 });
const dailyCount = (value: number | null): JSX.Element | string => (!value ? DASH : perDay(value));

/**
 * The recipients whose transactions failed in the table's own window. With the fork in the window they rank by the
 * daily out-of-gas failures added since it, averaged over each side's days so sides of different lengths compare;
 * otherwise by out-of-gas failures. Searchable by address; the 21,000-gas column shows only when a recipient in view
 * has a failure at 21,000 gas.
 */
export function FailingRecipientsTable({
  recipients,
  aroundFork,
  title,
  windowControl,
  isLoading,
}: {
  recipients: FailingRecipient[];
  /** Whether the window has days on both sides of the fork day, so the before and after columns mean something */
  aroundFork: boolean;
  /** Names the table's window, which is not the page's range */
  title: string;
  windowControl: ReactNode;
  isLoading: boolean;
}): JSX.Element {
  const [search, setSearch] = useState('');
  const query = search.trim().toLowerCase();
  const rows = query ? recipients.filter(r => r.address.includes(query)) : recipients;
  const { data: owners } = useContractOwners({ addresses: rows.slice(0, OWNER_LOOKUPS).map(r => r.address) });

  const columns: DataTableColumn<FailingRecipient>[] = [
    {
      id: 'recipient',
      header: 'Recipient',
      accessorKey: 'address',
      cell: ({ row }) => <RecipientCell address={row.original.address} owner={owners[row.original.address]} />,
      enableSorting: false,
    },
    ...(aroundFork
      ? [
          {
            id: 'added',
            header: 'Out-of-gas change per day',
            accessorFn: row => row.addedPerDay ?? 0,
            cell: ({ row }) => {
              const added = row.original.addedPerDay ?? 0;
              if (Math.abs(added) < 0.05) return DASH;
              return (
                <span className={added > 0 ? 'text-danger' : 'text-success'}>
                  {`${added > 0 ? '+' : '−'}${perDay(Math.abs(added))}`}
                </span>
              );
            },
            sortDescFirst: true,
            meta: numeric,
          } satisfies DataTableColumn<FailingRecipient>,
          {
            id: 'before',
            header: 'Out of gas per day, before',
            accessorFn: row => row.outOfGasPerDayBefore ?? 0,
            cell: ({ row }) => dailyCount(row.original.outOfGasPerDayBefore),
            sortDescFirst: true,
            meta: numeric,
          } satisfies DataTableColumn<FailingRecipient>,
          {
            id: 'after',
            header: 'Out of gas per day, after',
            accessorFn: row => row.outOfGasPerDayAfter ?? 0,
            cell: ({ row }) => dailyCount(row.original.outOfGasPerDayAfter),
            sortDescFirst: true,
            meta: { cellClassName: 'text-foreground tabular-nums whitespace-nowrap' },
          } satisfies DataTableColumn<FailingRecipient>,
        ]
      : [
          {
            id: 'out_of_gas',
            header: 'Out of gas',
            accessorKey: 'outOfGas',
            cell: ({ row }) => count(row.original.outOfGas),
            sortDescFirst: true,
            meta: { cellClassName: 'text-foreground tabular-nums whitespace-nowrap' },
          } satisfies DataTableColumn<FailingRecipient>,
        ]),
    {
      id: 'failed',
      header: 'Failed in range',
      accessorKey: 'failed',
      cell: ({ row }) => count(row.original.failed),
      sortDescFirst: true,
      meta: { ...numeric, columnClassName: 'hidden md:table-cell' },
    },
    ...(rows.some(r => r.failed21k > 0)
      ? [
          {
            id: 'failed21k',
            header: 'Failed at 21,000 gas',
            accessorKey: 'failed21k',
            cell: ({ row }) => count(row.original.failed21k),
            sortDescFirst: true,
            meta: { ...numeric, columnClassName: 'hidden md:table-cell' },
          } satisfies DataTableColumn<FailingRecipient>,
        ]
      : []),
  ];

  return (
    <TableCard
      title={title}
      actions={windowControl}
      filters={<TableSearch value={search} onChange={setSearch} placeholder="Search addresses" />}
    >
      <DataTable
        data={rows}
        columns={columns}
        isLoading={isLoading}
        pageSize={PAGE_SIZE}
        hideGlobalFilter
        hideColumnVisibility
        getRowId={row => row.address || 'creation'}
        emptyMessage={
          query ? 'No recipient matches this search' : 'Lab has no failed transactions by recipient for this window'
        }
      />
    </TableCard>
  );
}
