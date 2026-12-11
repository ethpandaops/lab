import type { JSX } from 'react';

import { DataTable, type DataTableColumn } from '@/components/DataTable';
import { Card } from '@/components/Layout/Card';
import { operatorName, type BuilderLedgerRow } from '@/pages/ethereum/consensus/builders/utils/builders';

const DASH = <span className="text-muted">-</span>;

const eth = (value: number): JSX.Element | string =>
  value === 0
    ? DASH
    : value < 0.05
      ? '<0.1'
      : value.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

const count = (value: number, danger = false): JSX.Element | string =>
  value === 0 ? DASH : <span className={danger ? 'text-danger' : undefined}>{value.toLocaleString()}</span>;

const share = (value: number): string => {
  const percent = value * 100;
  return percent > 0 && percent < 0.1 ? '<0.1%' : `${percent.toFixed(1)}%`;
};

/** Right-aligns a column's header and cells, with the header's sort arrow before its name so the name ends flush */
const RIGHT = 'text-right [&>div>div]:justify-end [&_button]:flex-row-reverse';

const numeric = { cellClassName: 'tabular-nums whitespace-nowrap', columnClassName: RIGHT };

const byName = (a: BuilderLedgerRow, b: BuilderLedgerRow): number => {
  if ((a.operator === null) !== (b.operator === null)) return a.operator ? -1 : 1;
  return operatorName(a.operator).localeCompare(operatorName(b.operator), 'en', { numeric: true });
};

const columns = (byOperator: boolean): DataTableColumn<BuilderLedgerRow>[] => [
  {
    id: 'builder',
    header: byOperator ? 'Operator' : 'Builder',
    accessorFn: row => operatorName(row.operator),
    sortingFn: (a, b) => byName(a.original, b.original),
    cell: ({ row }) => (
      <span title={row.original.operator?.address ?? undefined}>{operatorName(row.original.operator)}</span>
    ),
    meta: { cellClassName: 'text-foreground whitespace-nowrap' },
  },
  ...(byOperator
    ? [
        {
          id: 'indexes',
          header: 'Builder indexes',
          accessorFn: (row: BuilderLedgerRow) => row.builderIndexes.join(', '),
          sortingFn: (a, b) => (a.original.builderIndexes[0] ?? Infinity) - (b.original.builderIndexes[0] ?? Infinity),
          meta: { cellClassName: 'tabular-nums whitespace-nowrap' },
        } satisfies DataTableColumn<BuilderLedgerRow>,
      ]
    : []),
  {
    id: 'blocks',
    header: 'Blocks',
    accessorKey: 'blocks',
    cell: ({ row }) => row.original.blocks.toLocaleString(),
    sortDescFirst: true,
    meta: { cellClassName: 'text-foreground tabular-nums', columnClassName: RIGHT },
  },
  {
    id: 'share',
    header: 'Share',
    accessorKey: 'share',
    cell: ({ row }) => share(row.original.share),
    sortDescFirst: true,
    meta: numeric,
  },
  {
    id: 'withheld',
    header: () => (
      <span title="Won blocks whose payload never made it on chain (EIP-7732 calls these Empty)">Empty slots</span>
    ),
    accessorKey: 'withheld',
    cell: ({ row }) => count(row.original.withheld, true),
    sortDescFirst: true,
    meta: numeric,
  },
  {
    id: 'paid',
    header: 'Paid (ETH)',
    accessorKey: 'paidEth',
    cell: ({ row }) => eth(row.original.paidEth),
    sortDescFirst: true,
    meta: numeric,
  },
  {
    id: 'unpaid',
    header: 'Unpaid bids',
    accessorKey: 'unpaid',
    cell: ({ row }) => count(row.original.unpaid, true),
    sortDescFirst: true,
    meta: numeric,
  },
  {
    id: 'promised',
    header: 'Trusted payment (ETH)',
    accessorKey: 'promisedEth',
    cell: ({ row }) => eth(row.original.promisedEth),
    sortDescFirst: true,
    meta: { ...numeric, columnClassName: `hidden md:table-cell ${RIGHT}` },
  },
  {
    id: 'delay',
    header: 'Settled after (slots)',
    accessorFn: row => row.avgDelaySlots ?? undefined,
    sortUndefined: 'last',
    cell: ({ row }) => (row.original.avgDelaySlots === null ? DASH : row.original.avgDelaySlots.toFixed(1)),
    meta: { ...numeric, columnClassName: `hidden md:table-cell ${RIGHT}` },
  },
  {
    id: 'longest',
    header: 'Longest (slots)',
    accessorFn: row => row.maxDelaySlots ?? undefined,
    sortUndefined: 'last',
    sortDescFirst: true,
    cell: ({ row }) => (row.original.maxDelaySlots === null ? DASH : row.original.maxDelaySlots.toLocaleString()),
    meta: { ...numeric, columnClassName: `hidden lg:table-cell ${RIGHT}` },
  },
];

/**
 * Each operator's record over the range, `rangeLabel`: blocks won, won blocks whose payload never landed, bids the
 * chain paid or left unpaid, trusted payments promised outside the protocol and how many slots payment took. Self-builds sit last. With `byOperator`, a row is an
 * operator with the builder indexes it ran; without it, each row is one builder index.
 */
export function BuilderLedgerTable({
  rows,
  byOperator,
  rangeLabel,
}: {
  rows: BuilderLedgerRow[];
  byOperator: boolean;
  rangeLabel: string;
}): JSX.Element {
  return (
    <Card title={`Builder ledger, ${rangeLabel}`} allowContentOverflow>
      <DataTable
        data={rows}
        columns={columns(byOperator)}
        pageSize={25}
        hideGlobalFilter
        hideColumnVisibility
        getRowId={row => row.operator?.key ?? 'self-built'}
        emptyMessage="No blocks with a winning bid in this range"
      />
    </Card>
  );
}
