import { useMemo, type JSX } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { FctBlockArrivalByNode } from '@/api';
import { fctBlockArrivalByNodeServiceListOptions } from '@/api/@tanstack/react-query.gen';
import { DataTable, type DataTableColumn } from '@/components/DataTable';
import { Badge } from '@/components/Elements/Badge';
import { Alert } from '@/components/Feedback/Alert';
import { Card } from '@/components/Layout/Card';
import { useTableBounds } from '@/hooks/useBounds';
import { GLAMSTERDAM_RETRY } from '@/utils/glamsterdam';
import type { SlotArrivalsProps } from './SlotArrivals.types';

const TABLE = 'fct_block_arrival_by_node';

type Row = FctBlockArrivalByNode;
type TimingKey = {
  [K in keyof Row]-?: NonNullable<Row[K]> extends number ? K : never;
}[keyof Row];

function timing(key: TimingKey, header: string, columnClassName?: string, signed = false): DataTableColumn<Row> {
  return {
    id: key,
    header,
    accessorFn: row => row[key] ?? undefined,
    sortUndefined: 'last',
    cell: ({ row }) => {
      const value = row.original[key];
      if (value == null) return <span className="text-muted">–</span>;
      return `${signed && value > 0 ? '+' : ''}${value} ms`;
    },
    meta: { cellClassName: 'tabular-nums whitespace-nowrap', columnClassName },
  };
}

/** The last part of a client name, which tells observers apart; their shared prefix names the operator */
const shortName = (name: string): string => name.split('/').at(-1) ?? name;

const shortRoot = (root: string): string => root.slice(0, 10);

function columns(roots: string[], canonicalRoot: string | undefined): DataTableColumn<Row>[] {
  return [
    {
      id: 'observer',
      header: 'Observer',
      accessorFn: row => row.meta_client_name ?? '',
      cell: ({ row }) => (
        <span className="block max-w-48 truncate sm:max-w-72" title={row.original.meta_client_name}>
          {shortName(row.original.meta_client_name ?? '')}
        </span>
      ),
      meta: { cellClassName: 'text-foreground' },
    },
    {
      id: 'source',
      header: 'Source',
      accessorFn: row => (row.source === 'gossipsub' ? 'GossipSub' : 'Beacon API'),
      meta: { cellClassName: 'whitespace-nowrap', columnClassName: 'hidden sm:table-cell' },
    },
    ...(roots.length > 1
      ? [
          {
            id: 'root',
            header: 'Block root',
            accessorFn: (row: Row) => row.block_root ?? '',
            filterFn: 'equals',
            cell: ({ row }) => {
              const root = row.original.block_root ?? '';
              return (
                <span className="flex items-center gap-2 whitespace-nowrap">
                  <span className="font-mono" title={root}>
                    {shortRoot(root)}
                  </span>
                  {root === canonicalRoot && (
                    <Badge color="green" variant="border">
                      Canonical
                    </Badge>
                  )}
                </span>
              );
            },
            meta: {
              filterType: 'select',
              filterPlaceholder: 'All roots',
              filterOptions: roots.map(value => ({
                value,
                label: value === canonicalRoot ? `${shortRoot(value)} (canonical)` : shortRoot(value),
              })),
            },
          } satisfies DataTableColumn<Row>,
        ]
      : []),
    timing('block_seen_ms', 'Block'),
    timing('payload_seen_ms', 'Envelope'),
    timing('payload_minus_block_ms', 'Envelope − block', 'hidden md:table-cell', true),
    timing('first_column_minus_block_ms', 'First column − block', 'hidden lg:table-cell', true),
    {
      id: 'columns',
      header: 'Columns',
      accessorFn: row => row.column_count ?? 0,
      meta: { cellClassName: 'tabular-nums', columnClassName: 'hidden xl:table-cell' },
    },
    timing('payload_available_ms', 'Available', 'hidden md:table-cell'),
  ];
}

function rowId(row: Row): string {
  return JSON.stringify([row.block_root, row.source, row.meta_client_name]);
}

/** Keep the newest version of each observation until ClickHouse merges the older ones away. */
function newestObservations(rows: Row[]): Row[] {
  const newest = new Map<string, Row>();
  for (const row of rows) {
    const prior = newest.get(rowId(row));
    if (!prior || (row.updated_date_time ?? 0) >= (prior.updated_date_time ?? 0)) newest.set(rowId(row), row);
  }
  return Array.from(newest.values()).sort((a, b) => (a.block_seen_ms ?? Infinity) - (b.block_seen_ms ?? Infinity));
}

/**
 * When each observer first saw the slot's block, payload envelope, data columns and payload availability, for every
 * root two beacon nodes reported. Renders nothing for a slot before the arrival table starts or on a network without
 * it.
 */
export function SlotArrivals({ timestamp, canonicalRoot }: SlotArrivalsProps): JSX.Element | null {
  const bounds = useTableBounds(TABLE);
  const processed = !!bounds.data && timestamp < bounds.data.max;
  const query = useQuery({
    ...fctBlockArrivalByNodeServiceListOptions({
      query: { slot_start_date_time_eq: timestamp, page_size: 10_000 },
    }),
    enabled: processed,
    retry: GLAMSTERDAM_RETRY,
    select: response => newestObservations(response.fct_block_arrival_by_node ?? []),
  });
  const rows = query.data;
  const rootList = Array.from(new Set(rows?.flatMap(row => (row.block_root ? [row.block_root] : []))))
    .sort((a, b) => Number(b === canonicalRoot) - Number(a === canonicalRoot))
    .join(',');
  const tableColumns = useMemo(
    () => columns(rootList ? rootList.split(',') : [], canonicalRoot),
    [rootList, canonicalRoot]
  );
  if (!bounds.data || timestamp < bounds.data.min) return null;

  return (
    <Card title="Arrival by observer" subtitle="Times from slot start" allowContentOverflow>
      {query.isError ? (
        <Alert variant="error" title="Could not load arrival times" />
      ) : (
        <DataTable
          key={timestamp}
          data={rows ?? []}
          columns={tableColumns}
          isLoading={query.isLoading}
          getRowId={rowId}
          pageSize={10}
          hideColumnVisibility
          emptyMessage={processed ? 'No validated block was observed in this slot' : 'This slot is not processed yet'}
        />
      )}
    </Card>
  );
}
