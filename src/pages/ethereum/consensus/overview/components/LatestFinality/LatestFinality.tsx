import type { JSX } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { fctFinalizedCheckpointAgreementServiceListOptions } from '@/api/@tanstack/react-query.gen';
import { Stats } from '@/components/DataDisplay/Stats';
import { Epoch } from '@/components/Ethereum/Epoch';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';
import { useTableBounds } from '@/hooks/useBounds';
import { GLAMSTERDAM_RETRY } from '@/utils/glamsterdam';

/**
 * The newest epoch Xatu's nodes reported finalized, how long after its start the first node did, and how many agree on
 * its checkpoint root.
 * Point in time, so it sits outside the page's range. Renders nothing on a network without the finality table.
 */
export function LatestFinality(): JSX.Element | null {
  const bounds = useTableBounds('fct_finalized_checkpoint_agreement');
  const { data, isLoading, error } = useQuery({
    ...fctFinalizedCheckpointAgreementServiceListOptions({
      query: {
        epoch_start_date_time_gte: bounds.data?.min ?? 0,
        order_by: 'epoch_start_date_time DESC',
        page_size: 1,
      },
    }),
    enabled: !!bounds.data,
    refetchInterval: 60_000,
    retry: GLAMSTERDAM_RETRY,
    placeholderData: keepPreviousData,
  });

  if (!bounds.data) return null;
  if (isLoading) {
    return (
      <div className="mb-6 grid grid-cols-2 gap-px sm:grid-cols-3">
        <LoadingContainer className="h-28 rounded-l-sm" shimmer={false} />
        <LoadingContainer className="h-28" shimmer={false} />
        <LoadingContainer className="h-28 rounded-r-sm" shimmer={false} />
      </div>
    );
  }
  const row = data?.fct_finalized_checkpoint_agreement?.[0];
  if (!row && !error) return null;

  const nodes = row?.node_count ?? 0;
  const onRoot = row?.block_root_node_count ?? 0;
  const agree = (row?.block_root_count ?? 0) <= 1;
  // first_event_date_time is DateTime64, which the API returns in microseconds
  const finalizedAfter =
    row?.first_event_date_time && row.epoch_start_date_time
      ? row.first_event_date_time / 1_000_000 - row.epoch_start_date_time
      : null;
  return (
    <Stats
      className="mb-6"
      gridClassName="grid grid-cols-2 *:last:col-span-2 sm:grid-cols-3 sm:*:last:col-span-1"
      stats={[
        {
          id: 'epoch',
          name: 'Latest finalized epoch in Xatu',
          value: row ? <Epoch epoch={row.epoch ?? 0} /> : '–',
          subtitle: error ? <span className="text-danger">Could not refresh</span> : undefined,
        },
        {
          id: 'time-to-finality',
          name: 'Time to finality',
          value: finalizedAfter === null ? '–' : `${(finalizedAfter / 60).toFixed(1)} min`,
          subtitle: 'From epoch start to the first node reporting it',
        },
        {
          id: 'agreement',
          name: 'Xatu nodes on its root',
          value: row ? `${onRoot.toLocaleString()} of ${nodes.toLocaleString()}` : '–',
          valueClassName: !row ? undefined : agree ? 'text-success' : 'text-warning',
          subtitle: row && !agree ? `${row.block_root_count} roots reported` : undefined,
        },
      ]}
    />
  );
}
