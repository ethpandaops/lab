import { useState, type JSX } from 'react';

import { DataTable, type DataTableColumn } from '@/components/DataTable';
import { RecipientCell } from '@/components/Ethereum/RecipientCell';
import { useContractOwners } from '@/pages/ethereum/execution/gas-profiler/hooks/useContractOwners';
import type { FailingRecipient } from '@/pages/ethereum/forks/utils/failing-recipients';
import { TableCard, TableSearch } from '@/pages/ethereum/validators/components';
import { spanLabel, type DaySpan } from '@/utils/glamsterdam';

const DASH = <span className="text-muted">-</span>;
const PAGE_SIZE = 10;
/** Recipients whose owner names are looked up, the top of the ranking */
const OWNER_LOOKUPS = 150;
const numeric = { cellClassName: 'tabular-nums whitespace-nowrap' };
const perDay = (value: number): string => value.toLocaleString('en-US', { maximumFractionDigits: value < 10 ? 1 : 0 });
const dailyCount = (value: number): JSX.Element | string => (!value ? DASH : perDay(value));

/**
 * The recipients of failed transactions in the week either side of the fork, ranked by the out-of-gas failures a day
 * added since it. Searchable by address.
 */
export function FailingRecipientsTable({
  recipients,
  span,
  isLoading,
}: {
  recipients: FailingRecipient[];
  span: DaySpan;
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
    {
      id: 'added',
      header: 'Change per day',
      accessorKey: 'addedPerDay',
      cell: ({ row }) => {
        const added = row.original.addedPerDay;
        if (Math.abs(added) < 0.05) return DASH;
        return (
          <span className={added > 0 ? 'text-danger' : 'text-success'}>
            {`${added > 0 ? '+' : '−'}${perDay(Math.abs(added))}`}
          </span>
        );
      },
      sortDescFirst: true,
      meta: numeric,
    },
    {
      id: 'before',
      header: 'Per day, before',
      accessorKey: 'outOfGasPerDayBefore',
      cell: ({ row }) => dailyCount(row.original.outOfGasPerDayBefore),
      sortDescFirst: true,
      meta: numeric,
    },
    {
      id: 'after',
      header: 'Per day, after',
      accessorKey: 'outOfGasPerDayAfter',
      cell: ({ row }) => dailyCount(row.original.outOfGasPerDayAfter),
      sortDescFirst: true,
      meta: { cellClassName: 'text-foreground tabular-nums whitespace-nowrap' },
    },
    {
      id: 'failed',
      header: 'Failed for any reason',
      accessorKey: 'failed',
      cell: ({ row }) => (row.original.failed === 0 ? DASH : row.original.failed.toLocaleString()),
      sortDescFirst: true,
      meta: { ...numeric, columnClassName: 'hidden md:table-cell' },
    },
  ];

  return (
    <TableCard
      title="Transactions that ran out of gas, by recipient"
      actions={<span className="text-sm text-muted">{spanLabel(span)}</span>}
      filters={<TableSearch value={search} onChange={setSearch} placeholder="Search addresses" />}
    >
      <DataTable
        data={rows}
        columns={columns}
        isLoading={isLoading}
        pageSize={PAGE_SIZE}
        resetKey={query}
        hideGlobalFilter
        hideColumnVisibility
        getRowId={row => row.address || 'creation'}
        emptyMessage={query ? 'No recipient matches this search' : 'No failed transactions in these weeks'}
      />
    </TableCard>
  );
}
