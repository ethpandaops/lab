import { useMemo, type JSX } from 'react';
import { Link } from '@tanstack/react-router';

import type { IntBlockAccessListParallelism } from '@/api/types.gen';
import { DataTable, type DataTableColumn } from '@/components/DataTable';
import { BlockExplorerLink } from '@/components/Ethereum/BlockExplorerLink';
import { Alert } from '@/components/Feedback/Alert';
import { SegmentedControl } from '@/components/Forms/SegmentedControl';
import { Card } from '@/components/Layout/Card';
import { ScrollAnchor } from '@/components/Navigation/ScrollAnchor';
import type { BlockOrder } from '@/pages/ethereum/execution/block-access-lists/constants';
import {
  formatCeiling,
  formatPercent,
  fullness,
} from '@/pages/ethereum/execution/block-access-lists/utils/access-lists';
import { formatSlot } from '@/utils';
import { timestampToSlot } from '@/utils/beacon';
import { currentUtcDate, formatDayLabel } from '@/utils/time';

const ORDERS = [
  { value: 'overlap', label: 'Most overlap' },
  { value: 'size', label: 'Largest list' },
  { value: 'ceiling', label: 'Lowest ceiling' },
] as const;

const MICROS = 1_000_000;
const NUMERIC = 'tabular-nums whitespace-nowrap';

type Row = IntBlockAccessListParallelism;

/** The columns; a phone keeps the block and the figure the order ranks by */
function columns(order: BlockOrder, genesisTime: number): DataTableColumn<Row>[] {
  const only = (own: BlockOrder, otherwise: string): string | undefined => (own === order ? undefined : otherwise);
  return [
    {
      id: 'slot',
      header: 'Slot',
      accessorFn: row => timestampToSlot((row.block_date_time ?? 0) / MICROS, genesisTime),
      cell: ({ getValue }) => {
        const slot = getValue<number>();
        return (
          <Link
            to="/ethereum/slots/$slot"
            params={{ slot: String(slot) }}
            search={{ tab: 'execution' }}
            className="font-medium text-primary hover:underline"
          >
            {formatSlot(slot)}
          </Link>
        );
      },
      meta: { cellClassName: NUMERIC },
    },
    {
      id: 'block',
      header: 'Block',
      accessorKey: 'block_number',
      cell: ({ row }) => (
        <span className="flex items-center gap-2">
          {row.original.block_number}
          <BlockExplorerLink type="etherscan" blockNumber={row.original.block_number} />
        </span>
      ),
      meta: { cellClassName: NUMERIC, columnClassName: 'hidden lg:table-cell' },
    },
    {
      id: 'full',
      header: 'Gas used of limit',
      accessorFn: row => fullness(row) ?? 0,
      cell: ({ getValue }) => formatPercent(getValue<number>()),
      sortDescFirst: true,
      meta: { cellClassName: NUMERIC, columnClassName: 'hidden md:table-cell' },
    },
    {
      id: 'transactions',
      header: 'Transactions',
      accessorFn: row => row.transaction_count ?? 0,
      sortDescFirst: true,
      meta: { cellClassName: NUMERIC, columnClassName: 'hidden sm:table-cell' },
    },
    {
      id: 'overlap',
      header: 'Overlap',
      accessorFn: row => (1 - (row.independent_transaction_share ?? 0)) * 100,
      cell: ({ getValue }) => formatPercent(getValue<number>()),
      sortDescFirst: true,
      meta: { cellClassName: NUMERIC, columnClassName: only('overlap', 'hidden sm:table-cell') },
    },
    {
      id: 'items',
      header: 'List items',
      accessorFn: row => row.bal_items ?? 0,
      cell: ({ getValue }) => getValue<number>().toLocaleString('en-US'),
      sortDescFirst: true,
      meta: { cellClassName: NUMERIC, columnClassName: only('size', 'hidden sm:table-cell') },
    },
    {
      id: 'cap',
      header: 'Of item cap',
      accessorFn: row => (row.bal_item_limit_used ?? 0) * 100,
      cell: ({ getValue }) => formatPercent(getValue<number>()),
      sortDescFirst: true,
      meta: { cellClassName: NUMERIC, columnClassName: only('size', 'hidden lg:table-cell') },
    },
    {
      id: 'largest',
      header: 'Largest transaction',
      accessorFn: row => (row.critical_path_share ?? 0) * 100,
      cell: ({ getValue }) => formatPercent(getValue<number>()),
      sortDescFirst: true,
      meta: { cellClassName: NUMERIC, columnClassName: 'hidden md:table-cell' },
    },
    {
      id: 'ceiling',
      header: 'Speedup ceiling',
      accessorFn: row => (row.critical_path_share ? 1 / row.critical_path_share : undefined),
      sortUndefined: 'last',
      cell: ({ getValue }) => {
        const ceiling = getValue<number | undefined>();
        return ceiling === undefined ? '–' : formatCeiling(ceiling);
      },
      meta: { cellClassName: NUMERIC },
    },
  ];
}

/** One day's blocks that lead an order, each linked to its slot's Execution tab */
export function BlocksTable({
  day,
  genesisTime,
  order,
  onOrderChange,
  blocks,
  isLoading,
  error,
}: {
  day: string;
  genesisTime: number;
  order: BlockOrder;
  onOrderChange: (order: BlockOrder) => void;
  blocks: Row[];
  isLoading: boolean;
  error: Error | null;
}): JSX.Element {
  const tableColumns = useMemo(() => columns(order, genesisTime), [order, genesisTime]);
  return (
    <Card
      header={
        <div className="flex flex-wrap items-center justify-between gap-3">
          <ScrollAnchor id="blocks">
            <h3 className="text-sm/6 font-semibold text-foreground">
              {`Blocks that stand out, ${formatDayLabel(day)}${day === currentUtcDate() ? ' so far' : ''}`}
            </h3>
          </ScrollAnchor>
          <SegmentedControl
            options={ORDERS}
            value={order}
            onChange={onOrderChange}
            ariaLabel="Blocks by"
            className="pointer-coarse:h-10"
          />
        </div>
      }
      allowContentOverflow
    >
      {error ? (
        <Alert variant="error" title="Could not load the day's blocks" description={error.message} />
      ) : (
        <DataTable
          key={order}
          data={blocks}
          columns={tableColumns}
          isLoading={isLoading}
          pageSize={10}
          hideGlobalFilter
          hideColumnVisibility
          getRowId={row => String(row.block_number)}
          emptyMessage="No blocks to list on this day"
        />
      )}
    </Card>
  );
}
