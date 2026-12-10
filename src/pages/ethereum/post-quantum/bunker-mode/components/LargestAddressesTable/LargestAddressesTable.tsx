import { useState, type JSX } from 'react';

import { Badge, type BadgeColor } from '@/components/Elements/Badge';
import { Button } from '@/components/Elements/Button';
import { Alert } from '@/components/Feedback/Alert';
import { SegmentedControl } from '@/components/Forms/SegmentedControl';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';
import { Table } from '@/components/Lists/Table';
import { useNetwork } from '@/hooks/useNetwork';
import { LARGEST_MAX, LARGEST_PAGE } from '@/pages/ethereum/post-quantum/bunker-mode/constants';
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

type Filter = KeyExposure | 'all';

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

const total = (holders: ByExposure): number => KEY_EXPOSURES.reduce((sum, e) => sum + holders[e].count, 0);

/**
 * The largest balances on the range's last day, of every key exposure or one, with what each held on the range's
 * first day. Lists 100 at first and 100 more on request.
 */
export function LargestAddressesTable({ day, fromDay, holders, price }: LargestAddressesTableProps): JSX.Element {
  const { currentNetwork } = useNetwork();
  const explorer = currentNetwork?.service_urls?.explorer;
  const [filter, setFilter] = useState<Filter>('all');
  const [limit, setLimit] = useState(LARGEST_PAGE);
  const { rows, isLoading, isFetching, error } = useLargestAddresses(day, fromDay, filter, limit);
  const available = filter === 'all' ? total(holders) : holders[filter].count;
  const changeHeader = `Change since ${formatDayLabel(fromDay)}`;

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
          onChange={value => {
            setFilter(value);
            setLimit(LARGEST_PAGE);
          }}
          ariaLabel="Key exposure"
        />
      }
    >
      {error ? (
        <Alert variant="error" title="Could not load the largest addresses" description={error.message} />
      ) : isLoading ? (
        <LoadingContainer className="h-150 w-full rounded-sm" shimmer={false} />
      ) : (
        <div className="flex flex-col gap-4">
          <Table<LargestAddress & { rank: number }>
            variant="nested"
            data={rows.map((row, i) => ({ ...row, rank: i + 1 }))}
            getRowKey={row => row.address}
            columns={[
              { header: '#', accessor: row => row.rank, cellClassName: 'tabular-nums text-muted' },
              {
                header: 'Address',
                accessor: row =>
                  explorer ? (
                    <a
                      href={`${explorer}/address/${row.address}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-mono text-primary hover:underline"
                    >
                      {row.address}
                    </a>
                  ) : (
                    <span className="font-mono">{row.address}</span>
                  ),
                cellClassName: 'whitespace-nowrap',
              },
              {
                header: 'Address type',
                accessor: row => (
                  <Badge color={EXPOSURE_BADGE[row.exposure]} size="small">
                    {KEY_EXPOSURE_LABEL[row.exposure]}
                  </Badge>
                ),
              },
              {
                header: `Held on ${formatDayLabel(day)}`,
                accessor: row => formatEth(row.eth),
                cellClassName: 'tabular-nums whitespace-nowrap text-foreground',
              },
              {
                header: 'In US dollars',
                accessor: row => (price === null ? 'No price that day' : formatUsd(row.eth * price)),
                cellClassName: 'tabular-nums whitespace-nowrap',
              },
              {
                header: changeHeader,
                accessor: row => {
                  if (row.ethFrom === null) return `From under ${CUTOFF_ETH} ETH`;
                  const change = Math.round(row.eth - row.ethFrom);
                  if (change === 0) return 'No change';
                  return `${change > 0 ? '+' : '-'}${formatEth(Math.abs(change))}`;
                },
                cellClassName: 'tabular-nums whitespace-nowrap',
              },
            ]}
          />
          {limit < Math.min(available, LARGEST_MAX) && (
            <div>
              <Button
                variant="secondary"
                size="sm"
                disabled={isFetching || rows.length < limit}
                onClick={() => setLimit(l => Math.min(l + LARGEST_PAGE, LARGEST_MAX))}
              >
                Show {Math.min(LARGEST_PAGE, available - limit, LARGEST_MAX - limit)} more
              </Button>
            </div>
          )}
        </div>
      )}
    </TableCard>
  );
}
