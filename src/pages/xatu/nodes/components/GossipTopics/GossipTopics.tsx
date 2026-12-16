import { useMemo, type JSX } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { FctGossipsubMessageByNodeByTopicHourly } from '@/api';
import { fctGossipsubMessageByNodeByTopicHourlyServiceList } from '@/api/sdk.gen';
import { DataTable, type DataTableColumn } from '@/components/DataTable';
import { Alert } from '@/components/Feedback/Alert';
import { Card } from '@/components/Layout/Card';
import { useTableBounds } from '@/hooks/useBounds';
import { useNetwork } from '@/hooks/useNetwork';
import { fetchAllPages } from '@/utils/api-pagination';
import { GLAMSTERDAM_RETRY } from '@/utils/glamsterdam';
import { formatBytes } from '@/utils/number';
import { formatTimeRange } from '@/utils/time';

const TABLE = 'fct_gossipsub_message_by_node_by_topic_hourly';
const HOUR = 3600;

type Row = FctGossipsubMessageByNodeByTopicHourly;
type NumericKey = {
  [K in keyof Row]-?: NonNullable<Row[K]> extends number ? K : never;
}[keyof Row];

const numeric = 'tabular-nums whitespace-nowrap';

function count(key: NumericKey, header: string, columnClassName?: string): DataTableColumn<Row> {
  return {
    id: key,
    header,
    accessorFn: row => row[key] ?? 0,
    cell: ({ row }) => (row.original[key] ?? 0).toLocaleString(),
    sortDescFirst: true,
    meta: { cellClassName: numeric, columnClassName },
  };
}

function size(key: NumericKey, header: string, columnClassName?: string): DataTableColumn<Row> {
  return {
    id: key,
    header,
    accessorFn: row => row[key] ?? 0,
    cell: ({ row }) => formatBytes(row.original[key] ?? 0),
    sortDescFirst: true,
    meta: { cellClassName: numeric, columnClassName },
  };
}

/** The last part of a sentry's client name, which tells sentries apart; their shared prefix names the network */
const shortName = (name: string): string => name.split('/').at(-1) ?? name;

function columns(digests: string[]): DataTableColumn<Row>[] {
  return [
    {
      id: 'topic',
      header: 'Topic',
      accessorFn: row => row.topic_name ?? '',
      cell: ({ row }) => (
        <>
          {row.original.topic_name}
          <span className="block max-w-40 truncate text-muted sm:hidden">
            {shortName(row.original.meta_client_name ?? '')}
          </span>
        </>
      ),
      meta: { cellClassName: 'text-foreground whitespace-nowrap' },
    },
    {
      id: 'sentry',
      header: 'Sentry',
      accessorFn: row => row.meta_client_name ?? '',
      cell: ({ row }) => (
        <span className="block max-w-56 truncate" title={row.original.meta_client_name}>
          {shortName(row.original.meta_client_name ?? '')}
        </span>
      ),
      meta: { columnClassName: 'hidden sm:table-cell' },
    },
    ...(digests.length > 1
      ? [
          {
            id: 'digest',
            header: 'Fork digest',
            accessorFn: (row: Row) => row.topic_fork_digest_value ?? '',
            filterFn: 'equals',
            meta: {
              cellClassName: 'font-mono',
              columnClassName: 'hidden md:table-cell',
              filterType: 'select',
              filterPlaceholder: 'All digests',
              filterOptions: digests.map(value => ({ value, label: value })),
            },
          } satisfies DataTableColumn<Row>,
        ]
      : []),
    count('delivered_count', 'Delivered'),
    count('duplicate_count', 'Duplicates'),
    count('rejected_count', 'Rejected', 'hidden md:table-cell'),
    count('unique_peer_count', 'Peers', 'hidden lg:table-cell'),
    size('delivered_bytes', 'Delivered size', 'hidden lg:table-cell'),
    size('duplicate_bytes', 'Duplicate size', 'hidden md:table-cell'),
  ];
}

function topicKey(row: Row): string {
  return JSON.stringify([row.topic_name, row.topic_fork_digest_value, row.meta_client_name]);
}

/** A recount replaces the previous version, but both may be visible before ClickHouse merges them. */
function latestTopics(rows: Row[]): Row[] {
  const latest = new Map<string, Row>();
  for (const row of rows) {
    const key = topicKey(row);
    const prior = latest.get(key);
    if (!prior || (row.updated_date_time ?? 0) >= (prior.updated_date_time ?? 0)) latest.set(key, row);
  }
  return Array.from(latest.values()).sort((a, b) => (b.duplicate_bytes ?? 0) - (a.duplicate_bytes ?? 0));
}

/**
 * Remote GossipSub messages per sentry, fork digest and topic in the latest hour the table has closed. Renders
 * nothing on a network without the table.
 */
export function GossipTopics(): JSX.Element | null {
  const { currentNetwork } = useNetwork();
  const bounds = useTableBounds(TABLE);
  const hour = bounds.data ? Math.floor(bounds.data.max / HOUR) * HOUR - HOUR : undefined;
  const query = useQuery({
    queryKey: [TABLE, currentNetwork?.name, hour],
    queryFn: ({ signal }) =>
      fetchAllPages<Row>(
        fctGossipsubMessageByNodeByTopicHourlyServiceList,
        {
          query: {
            hour_start_date_time_eq: hour,
            updated_date_time_gte: (hour ?? 0) + HOUR,
            page_size: 10_000,
            order_by: 'meta_client_name, topic_fork_digest_value, topic_name',
          },
        },
        TABLE,
        signal
      ),
    enabled: hour !== undefined && !!currentNetwork,
    retry: GLAMSTERDAM_RETRY,
    select: latestTopics,
  });
  const rows = query.data;
  const digestList = Array.from(new Set(rows?.map(row => row.topic_fork_digest_value ?? '')))
    .sort()
    .join(',');
  const tableColumns = useMemo(() => columns(digestList ? digestList.split(',') : []), [digestList]);
  if (hour === undefined) return null;
  return (
    <Card
      title="GossipSub by topic, latest hour"
      subtitle={`${formatTimeRange(hour, hour + HOUR)}. Counts come from sampled traces.`}
      allowContentOverflow
    >
      {query.isError ? (
        <Alert variant="error" title="Could not load GossipSub traces" />
      ) : (
        <DataTable
          key={hour}
          data={rows ?? []}
          columns={tableColumns}
          isLoading={query.isLoading}
          getRowId={topicKey}
          pageSize={10}
          hideColumnVisibility
          emptyMessage="No GossipSub traces in this hour"
        />
      )}
    </Card>
  );
}
