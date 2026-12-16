import type { JSX } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { FctBlockArrivalByNode } from '@/api';
import { fctBlockArrivalByNodeServiceListOptions } from '@/api/@tanstack/react-query.gen';
import { DataTable, type DataTableColumn } from '@/components/DataTable';
import { Card } from '@/components/Layout/Card';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';
import { GLAMSTERDAM_RETRY } from '@/utils/glamsterdam';
import type { SlotArrivalsProps } from './SlotArrivals.types';

function timing(
  key: keyof FctBlockArrivalByNode,
  header: string,
  signed = false
): DataTableColumn<FctBlockArrivalByNode> {
  return {
    accessorKey: key,
    header,
    cell: ({ row }) => {
      const value = row.original[key];
      if (value == null) return <span className="text-muted">—</span>;
      return (
        <span className="whitespace-nowrap tabular-nums">
          {signed && Number(value) > 0 ? '+' : ''}
          {value} ms
        </span>
      );
    },
  };
}

function columns(roots: string[]): DataTableColumn<FctBlockArrivalByNode>[] {
  return [
    { accessorKey: 'meta_client_name', header: 'Observer' },
    {
      accessorKey: 'source',
      header: 'Source',
      cell: ({ row }) => (row.original.source === 'gossipsub' ? 'GossipSub' : 'Beacon API'),
    },
    {
      accessorKey: 'block_root',
      header: 'Root',
      meta:
        roots.length > 1
          ? {
              filterType: 'select',
              filterPlaceholder: 'All roots',
              filterOptions: roots.map(value => ({ value, label: value.slice(0, 10) })),
            }
          : undefined,
      cell: ({ row }) => (
        <span title={row.original.block_root} className="font-mono">
          {row.original.block_root?.slice(0, 10)}
        </span>
      ),
    },
    timing('block_seen_ms', 'Block'),
    timing('payload_seen_ms', 'Envelope'),
    timing('payload_minus_block_ms', 'Envelope − block', true),
    timing('first_column_minus_block_ms', 'First column − block', true),
    { accessorKey: 'column_count', header: 'Columns' },
    timing('last_column_seen_ms', 'Last column'),
    timing('payload_available_ms', 'Available'),
  ];
}

/** Compare observations made on the same clock and for the same block. */
export function SlotArrivals({ timestamp }: SlotArrivalsProps): JSX.Element {
  const query = useQuery({
    ...fctBlockArrivalByNodeServiceListOptions({
      query: { slot_start_date_time_eq: timestamp, page_size: 10000 },
    }),
    retry: GLAMSTERDAM_RETRY,
  });
  const rows = query.data?.fct_block_arrival_by_node ?? [];
  const roots = Array.from(new Set(rows.flatMap(row => (row.block_root ? [row.block_root] : []))));
  return (
    <Card
      title="Arrival by observer"
      subtitle={`${roots.length > 1 ? `${roots.length} validated roots. ` : ''}Times from slot start. Negative differences mean the envelope or column arrived before the block.`}
    >
      {query.isLoading ? (
        <LoadingContainer className="h-64 rounded-sm" />
      ) : query.isError ? (
        <p role="alert">Couldn’t load arrival times.</p>
      ) : rows.length === 0 ? (
        <p className="text-sm text-muted">No arrivals recorded for this slot.</p>
      ) : (
        <DataTable
          data={rows}
          key={timestamp}
          columns={columns(roots)}
          getRowId={row => JSON.stringify([row.block_root, row.source, row.meta_client_name])}
          pageSize={10}
        />
      )}
    </Card>
  );
}
