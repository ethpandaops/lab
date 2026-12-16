import type { JSX } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { FctGossipsubMessageByTopicHourly } from '@/api';
import { fctGossipsubMessageByTopicHourlyServiceListOptions } from '@/api/@tanstack/react-query.gen';
import { DataTable, type DataTableColumn } from '@/components/DataTable';
import { Card } from '@/components/Layout/Card';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';
import { GLAMSTERDAM_RETRY } from '@/utils/glamsterdam';
import { formatBytes } from '@/utils/number';
import type { GossipTopicsProps } from './GossipTopics.types';

const columns: DataTableColumn<FctGossipsubMessageByTopicHourly>[] = [
  { accessorKey: 'topic_name', header: 'Topic' },
  { accessorKey: 'meta_client_name', header: 'Sentry' },
  { accessorKey: 'topic_fork_digest_value', header: 'Fork digest' },
  {
    accessorKey: 'delivered_count',
    header: 'Delivered',
    cell: ({ row }) => row.original.delivered_count?.toLocaleString(),
  },
  {
    accessorKey: 'duplicate_count',
    header: 'Duplicates',
    cell: ({ row }) => row.original.duplicate_count?.toLocaleString(),
  },
  {
    accessorKey: 'rejected_count',
    header: 'Rejected',
    cell: ({ row }) => row.original.rejected_count?.toLocaleString(),
  },
  {
    accessorKey: 'unique_message_count',
    header: 'Unique messages',
    cell: ({ row }) => row.original.unique_message_count?.toLocaleString(),
  },
  {
    accessorKey: 'unique_peer_count',
    header: 'Peers',
    cell: ({ row }) => row.original.unique_peer_count?.toLocaleString(),
  },
  {
    accessorKey: 'delivered_bytes',
    header: 'Delivered bytes',
    cell: ({ row }) => formatBytes(Number(row.original.delivered_bytes)),
  },
  {
    accessorKey: 'duplicate_bytes',
    header: 'Duplicate bytes',
    cell: ({ row }) => formatBytes(Number(row.original.duplicate_bytes)),
  },
  {
    accessorKey: 'rejected_bytes',
    header: 'Rejected bytes',
    cell: ({ row }) => formatBytes(Number(row.original.rejected_bytes)),
  },
];

function topicKey(row: FctGossipsubMessageByTopicHourly): string {
  return JSON.stringify([row.topic_name, row.topic_fork_digest_value, row.meta_client_name]);
}

// A recount replaces the previous version, but both may be visible before ClickHouse merges them.
function latestTopics(rows: FctGossipsubMessageByTopicHourly[]): FctGossipsubMessageByTopicHourly[] {
  const latest = new Map<string, FctGossipsubMessageByTopicHourly>();
  for (const row of rows) {
    const key = topicKey(row);
    const prior = latest.get(key);
    if (!prior || (row.updated_date_time ?? 0) > (prior.updated_date_time ?? 0)) latest.set(key, row);
  }
  return Array.from(latest.values()).sort((a, b) => (b.duplicate_bytes ?? 0) - (a.duplicate_bytes ?? 0));
}

/** Trace sentries have their own identities, independent of the contributor's beacon nodes. */
export function GossipTopics({ now }: GossipTopicsProps): JSX.Element {
  const hour = Math.floor(now / 3600) * 3600 - 3600;
  const start = new Date(hour * 1000).toISOString().slice(0, 16).replace('T', ' ');
  const query = useQuery({
    ...fctGossipsubMessageByTopicHourlyServiceListOptions({
      // Only use recounts made after this hour closed.
      query: {
        hour_start_date_time_eq: hour,
        updated_date_time_gte: hour + 3600,
        page_size: 10000,
        order_by: 'updated_date_time desc',
      },
    }),
    retry: GLAMSTERDAM_RETRY,
    refetchInterval: query => (query.state.status === 'error' ? false : 300_000),
    select: response => latestTopics(response.fct_gossipsub_message_by_topic_hourly ?? []),
  });
  const rows = query.data ?? [];
  return (
    <Card
      title="GossipSub by topic"
      subtitle={`Hour starting ${start} UTC. Sentries may sample remote messages. Sizes exclude transport overhead.`}
    >
      {query.isLoading ? (
        <LoadingContainer className="h-64 rounded-sm" />
      ) : query.isError ? (
        <p role="alert">Couldn’t load GossipSub traces.</p>
      ) : rows.length === 0 ? (
        <p className="text-sm text-muted">No GossipSub traces for this hour.</p>
      ) : (
        <DataTable key={hour} data={rows} columns={columns} getRowId={topicKey} pageSize={10} />
      )}
    </Card>
  );
}
