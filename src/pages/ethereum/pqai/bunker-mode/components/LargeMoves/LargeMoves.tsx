import type { JSX } from 'react';

import { DataTable, type DataTableColumn } from '@/components/DataTable';
import { Stats } from '@/components/DataDisplay/Stats';
import { Alert } from '@/components/Feedback/Alert';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';
import { useNetwork } from '@/hooks/useNetwork';
import { MOVE_ETH, type Move } from '@/pages/ethereum/pqai/bunker-mode/utils/key-exposure';
import { TableCard } from '@/pages/ethereum/validators/components';
import { formatDayLabel } from '@/pages/ethereum/validators/utils/overview';

import type { LargeMovesProps } from './LargeMoves.types';

const sign = (value: number): string => (value > 0 ? '+' : value < 0 ? '-' : '');
const formatPoints = (points: number): string => `${sign(points)}${Math.abs(points).toFixed(2)} points`;
const formatEth = (eth: number): string => `${Math.round(eth).toLocaleString('en-US')} ETH`;

/**
 * How much of the range's move in the never-signed share comes from addresses whose never-signed ETH changed by
 * `MOVE_ETH` or more, and those addresses.
 */
export function LargeMoves({
  fromDay,
  toDay,
  points,
  moves,
  resetKey,
  isLoading,
  error,
}: LargeMovesProps): JSX.Element {
  const { currentNetwork } = useNetwork();
  const explorer = currentNetwork?.service_urls?.explorer;
  const fromMoves = moves.reduce((sum, move) => sum + move.points, 0);

  if (error) return <Alert variant="error" title="Could not load the large moves" description={error.message} />;

  const columns: DataTableColumn<Move>[] = [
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
      id: 'from',
      header: `Never-signed on ${formatDayLabel(fromDay)}`,
      enableSorting: false,
      cell: ({ row }) => formatEth(row.original.from),
    },
    {
      id: 'to',
      header: `Never-signed on ${formatDayLabel(toDay)}`,
      enableSorting: false,
      cell: ({ row }) => formatEth(row.original.to),
    },
    {
      id: 'change',
      header: 'Change',
      enableSorting: false,
      cell: ({ row }) => {
        const change = row.original.to - row.original.from;
        return `${sign(change)}${formatEth(Math.abs(change))}`;
      },
      meta: { cellClassName: 'text-foreground' },
    },
    {
      id: 'points',
      header: 'Share',
      enableSorting: false,
      cell: ({ row }) => formatPoints(row.original.points),
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      {isLoading ? (
        <LoadingContainer className="h-28 w-full rounded-sm" shimmer={false} />
      ) : (
        <Stats
          gridClassName="grid grid-cols-1 gap-4 sm:grid-cols-3"
          stats={[
            { id: 'change', name: 'Change in never-signed share', value: formatPoints(points) },
            {
              id: 'moves',
              name: `Moves of ${MOVE_ETH.toLocaleString('en-US')} ETH or more`,
              value: formatPoints(fromMoves),
              subtitle: `${moves.length.toLocaleString('en-US')} addresses`,
            },
            { id: 'rest', name: 'Everything else', value: formatPoints(points - fromMoves) },
          ]}
        />
      )}
      <TableCard>
        <DataTable
          data={moves}
          resetKey={resetKey}
          columns={columns}
          isLoading={isLoading}
          getRowId={row => row.address}
          hideGlobalFilter
          hideColumnVisibility
        />
      </TableCard>
    </div>
  );
}
