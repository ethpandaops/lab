import type { JSX } from 'react';
import { useQuery } from '@tanstack/react-query';

import { fctFinalizedCheckpointAgreementServiceListOptions } from '@/api/@tanstack/react-query.gen';
import { Stats } from '@/components/DataDisplay/Stats';
import { Timestamp } from '@/components/DataDisplay/Timestamp';
import { Epoch } from '@/components/Ethereum/Epoch';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';
import { useTableBounds } from '@/hooks/useBounds';

const HOUR = 3_600;

/**
 * The newest epoch Xatu's nodes reported finalized, and how many of them agree on its checkpoint root. Point in time,
 * so it sits outside the page's range. Renders nothing on a network without the finality table.
 */
export function LatestFinality(): JSX.Element | null {
  const bounds = useTableBounds('fct_finalized_checkpoint_agreement');
  const since = bounds.data ? bounds.data.max - 6 * HOUR : 0;
  const { data, isLoading, error } = useQuery({
    ...fctFinalizedCheckpointAgreementServiceListOptions({
      query: { epoch_start_date_time_gte: since, order_by: 'epoch_start_date_time DESC', page_size: 1 },
    }),
    enabled: !!bounds.data,
    refetchInterval: 60_000,
  });

  if (!bounds.data) return null;
  if (isLoading) return <LoadingContainer className="mb-6 h-24 w-full rounded-sm" shimmer={false} />;
  const row = data?.fct_finalized_checkpoint_agreement?.[0];
  if (error || !row) return null;

  const nodes = row.node_count ?? 0;
  const onRoot = row.block_root_node_count ?? 0;
  const agree = (row.block_root_count ?? 0) <= 1;
  return (
    <Stats
      className="mb-6"
      gridClassName="grid grid-cols-2"
      stats={[
        {
          id: 'epoch',
          name: 'Latest finalized epoch',
          value: <Epoch epoch={row.epoch ?? 0} />,
          subtitle: <Timestamp timestamp={row.epoch_start_date_time ?? 0} format="relative" />,
        },
        {
          id: 'agreement',
          name: 'Xatu nodes on its root',
          value: `${onRoot.toLocaleString()} of ${nodes.toLocaleString()}`,
          valueClassName: agree ? 'text-success' : 'text-warning',
          subtitle: agree ? undefined : `${row.block_root_count} roots reported`,
        },
      ]}
    />
  );
}
