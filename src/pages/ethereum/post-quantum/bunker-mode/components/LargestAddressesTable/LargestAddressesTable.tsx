import { useState, type JSX } from 'react';

import { DataTable, type DataTableColumn } from '@/components/DataTable';
import { Badge, type BadgeColor } from '@/components/Elements/Badge';
import { Alert } from '@/components/Feedback/Alert';
import { SegmentedControl } from '@/components/Forms/SegmentedControl';
import { useNetwork } from '@/hooks/useNetwork';
import { LARGEST_PAGE_SIZE } from '@/pages/ethereum/post-quantum/bunker-mode/constants';
import {
  useLargestAddresses,
  type LargestAddress,
} from '@/pages/ethereum/post-quantum/bunker-mode/hooks/useLargestAddresses';
import {
  CUTOFF_ETH,
  KEY_EXPOSURE_LABEL,
  KEY_EXPOSURES,
  type ByExposure,
  type KeyExposure,
} from '@/pages/ethereum/post-quantum/bunker-mode/utils/key-exposure';
import { TableCard } from '@/pages/ethereum/validators/components';
import { formatDayLabel } from '@/pages/ethereum/validators/utils/overview';

import type { LargestAddressesTableProps } from './LargestAddressesTable.types';

const EXPOSURE_BADGE: Record<KeyExposure, BadgeColor> = {
  never_signed: 'green',
  signed: 'orange',
  contract: 'gray',
};

const formatEth = (eth: number): string => `${Math.round(eth).toLocaleString('en-US')} ETH`;
const formatUsd = (usd: number): string =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(usd);
const dayOf = (seconds: number): string => new Date(seconds * 1000).toISOString().slice(0, 10);

const total = (holders: ByExposure): number => KEY_EXPOSURES.reduce((sum, e) => sum + holders[e].count, 0);

/**
 * The largest balances on the range's last day, of every key exposure or one, a page at a time, with what each held on
 * the range's first day and when signed addresses last signed.
 */
export function LargestAddressesTable({
  day,
  fromDay,
  holders,
  price,
  filter,
  onFilterChange,
}: LargestAddressesTableProps): JSX.Element {
  const { currentNetwork } = useNetwork();
  const explorer = currentNetwork?.service_urls?.explorer;
  const listKey = `${day}|${fromDay}|${filter}`;
  const [paging, setPaging] = useState({ key: listKey, pageIndex: 0, pageSize: LARGEST_PAGE_SIZE });
  const pageIndex = paging.key === listKey ? paging.pageIndex : 0;
  const { pageSize } = paging;
  const { rows, isLoading, error } = useLargestAddresses(day, fromDay, filter, pageIndex, pageSize);
  const available = filter === 'all' ? total(holders) : holders[filter].count;

  const columns: DataTableColumn<LargestAddress & { rank: number }>[] = [
    { id: 'rank', header: '#', accessorKey: 'rank', enableSorting: false },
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
      id: 'exposure',
      header: 'Address type',
      enableSorting: false,
      cell: ({ row }) => (
        <Badge color={EXPOSURE_BADGE[row.original.exposure]} size="small">
          {KEY_EXPOSURE_LABEL[row.original.exposure]}
        </Badge>
      ),
    },
    {
      id: 'eth',
      header: `Held on ${formatDayLabel(day)}`,
      enableSorting: false,
      cell: ({ row }) => formatEth(row.original.eth),
      meta: { cellClassName: 'text-foreground' },
    },
    {
      id: 'usd',
      header: 'In US dollars',
      enableSorting: false,
      cell: ({ row }) => (price === null ? 'No price that day' : formatUsd(row.original.eth * price)),
    },
    {
      id: 'change',
      header: `Change since ${formatDayLabel(fromDay)}`,
      enableSorting: false,
      cell: ({ row }) => {
        const { eth, ethFrom } = row.original;
        if (ethFrom === null) return `From under ${CUTOFF_ETH} ETH`;
        const change = Math.round(eth - ethFrom);
        if (change === 0) return 'No change';
        return `${change > 0 ? '+' : '-'}${formatEth(Math.abs(change))}`;
      },
    },
    {
      id: 'lastSigned',
      header: 'Last signed',
      enableSorting: false,
      cell: ({ row }) => {
        if (row.original.exposure === 'never_signed') return 'Never';
        return row.original.lastSigned === null ? '' : formatDayLabel(dayOf(row.original.lastSigned));
      },
    },
  ];

  return (
    <TableCard
      filters={
        <SegmentedControl
          options={(['all', ...KEY_EXPOSURES] as const).map(value => {
            const count = value === 'all' ? total(holders) : holders[value].count;
            return {
              value,
              label: `${value === 'all' ? 'All' : KEY_EXPOSURE_LABEL[value]} ${count.toLocaleString('en-US')}`,
              disabled: count === 0,
            };
          })}
          value={filter}
          onChange={onFilterChange}
          ariaLabel="Key exposure"
        />
      }
    >
      {error ? (
        <Alert variant="error" title="Could not load the largest addresses" description={error.message} />
      ) : (
        <DataTable
          data={rows.map((row, i) => ({ ...row, rank: pageIndex * pageSize + i + 1 }))}
          columns={columns}
          isLoading={isLoading}
          manualPagination
          pageIndex={pageIndex}
          pageSize={pageSize}
          pageCount={Math.max(1, Math.ceil(available / pageSize))}
          onPaginationChange={(index, size) =>
            setPaging({ key: listKey, pageIndex: size === pageSize ? index : 0, pageSize: size })
          }
          getRowId={row => row.address}
          hideGlobalFilter
          hideColumnVisibility
        />
      )}
    </TableCard>
  );
}
