import { useState, type JSX } from 'react';

import { DataTable, type DataTableColumn } from '@/components/DataTable';
import { Alert } from '@/components/Feedback/Alert';
import { Card } from '@/components/Layout/Card';
import { useNetwork } from '@/hooks/useNetwork';
import { LARGEST_PAGE_SIZE } from '@/pages/ethereum/post-quantum/bunker-mode/constants';
import { useSignedAgain, type SignedAgain } from '@/pages/ethereum/post-quantum/bunker-mode/hooks/useSignedAgain';
import { formatDayLabel } from '@/pages/ethereum/validators/utils/overview';

interface SignedAgainTableProps {
  /** Filter on day_start_date selecting the range's days */
  rangeFilter: Record<string, string>;
  /** Smallest balance the day before, in ETH, the list keeps */
  minEth: number;
  /** Addresses the list holds over the range at `minEth` or more */
  total: number;
  /** ETH/USD close of each day of the range, by UTC day */
  prices: ReadonlyMap<string, number | null>;
}

const YEAR_SECONDS = 365.25 * 86_400;

const formatEth = (eth: number): string => `${Math.round(eth).toLocaleString('en-US')} ETH`;
const formatUsd = (usd: number): string =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(usd);
const dayOf = (seconds: number): string => new Date(seconds * 1000).toISOString().slice(0, 10);

/**
 * Signed holders that signed again after a year or more on the range's days, largest balance first, a page at a time.
 */
export function SignedAgainTable({ rangeFilter, minEth, total, prices }: SignedAgainTableProps): JSX.Element {
  const { currentNetwork } = useNetwork();
  const explorer = currentNetwork?.service_urls?.explorer;
  const listKey = `${JSON.stringify(rangeFilter)}|${minEth}`;
  const [paging, setPaging] = useState({ key: listKey, pageIndex: 0, pageSize: LARGEST_PAGE_SIZE });
  const pageIndex = paging.key === listKey ? paging.pageIndex : 0;
  const { pageSize } = paging;
  const { rows, isLoading, error } = useSignedAgain(rangeFilter, minEth, pageIndex, pageSize);

  const columns: DataTableColumn<SignedAgain>[] = [
    {
      id: 'address',
      header: 'Address',
      enableSorting: false,
      cell: ({ row }) =>
        explorer ? (
          <a
            href={`${explorer}/address/${row.original.address}`}
            target="_blank"
            rel="noopener noreferrer"
            className="font-mono text-primary hover:underline"
          >
            {row.original.address}
          </a>
        ) : (
          <span className="font-mono">{row.original.address}</span>
        ),
    },
    {
      id: 'day',
      header: 'Signed again',
      enableSorting: false,
      cell: ({ row }) => formatDayLabel(row.original.day),
      meta: { cellClassName: 'text-foreground' },
    },
    {
      id: 'before',
      header: 'Signed before that',
      enableSorting: false,
      cell: ({ row }) => formatDayLabel(dayOf(row.original.signedBefore)),
    },
    {
      id: 'idle',
      header: 'Idle for',
      enableSorting: false,
      cell: ({ row }) => `${((row.original.signedAt - row.original.signedBefore) / YEAR_SECONDS).toFixed(1)} years`,
      meta: { cellClassName: 'text-foreground' },
    },
    {
      id: 'eth',
      header: 'Held the day before',
      enableSorting: false,
      cell: ({ row }) => formatEth(row.original.eth),
      meta: { cellClassName: 'text-foreground' },
    },
    {
      id: 'usd',
      header: 'In US dollars',
      enableSorting: false,
      cell: ({ row }) => {
        const price = prices.get(row.original.day) ?? null;
        return price === null ? 'No price that day' : formatUsd(row.original.eth * price);
      },
    },
  ];

  return (
    <Card title="Largest first">
      {error ? (
        <Alert variant="error" title="Could not load the addresses" description={error.message} />
      ) : (
        <DataTable
          data={rows}
          columns={columns}
          isLoading={isLoading}
          manualPagination
          pageIndex={pageIndex}
          pageSize={pageSize}
          pageCount={Math.max(1, Math.ceil(total / pageSize))}
          onPaginationChange={(index, size) =>
            setPaging({ key: listKey, pageIndex: size === pageSize ? index : 0, pageSize: size })
          }
          getRowId={row => `${row.day}-${row.address}`}
          emptyMessage="No signed holder signed again after a year or more"
          hideGlobalFilter
          hideColumnVisibility
        />
      )}
    </Card>
  );
}
