import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';

import { dimBuilderServiceList, fctBlockPayloadFirstSeenHistogramByBuilderDailyServiceList } from '@/api/sdk.gen';
import type { DimBuilder, FctBlockPayloadFirstSeenHistogramByBuilderDaily } from '@/api/types.gen';
import { useNetwork } from '@/hooks/useNetwork';
import { operatorsOf, type OperatorOf } from '@/pages/ethereum/consensus/builders/utils/builders';
import { fetchAllPages } from '@/utils/api-pagination';
import { GLAMSTERDAM_RETRY } from '@/utils/glamsterdam';

const PAGE_SIZE = 10_000;

/** Days one request reads, few enough that their rows fit a page or two, so a long range loads in parallel */
const DAYS_PER_REQUEST = 20;

/**
 * Every builder's canonical blocks on `days` by when their payload reached beacon nodes, and who runs each builder.
 * The fork day counts from the fork, as no block before it has a builder. Reads nothing unless `enabled`.
 */
export function usePayloadHistogram(
  days: string[],
  enabled = true
): {
  rows: FctBlockPayloadFirstSeenHistogramByBuilderDaily[];
  operatorOf: OperatorOf;
  isLoading: boolean;
  error: Error | null;
} {
  const { currentNetwork } = useNetwork();
  const network = currentNetwork?.name;
  const { data, isLoading, error } = useQuery({
    queryKey: ['builders', 'payload-histogram', network, days[0], days.at(-1)],
    queryFn: async ({ signal }) => {
      const chunks = Array.from({ length: Math.ceil(days.length / DAYS_PER_REQUEST) }, (_, i) =>
        days.slice(i * DAYS_PER_REQUEST, (i + 1) * DAYS_PER_REQUEST)
      );
      const [rows, builders] = await Promise.all([
        Promise.all(
          chunks.map(chunk =>
            fetchAllPages<FctBlockPayloadFirstSeenHistogramByBuilderDaily>(
              fctBlockPayloadFirstSeenHistogramByBuilderDailyServiceList,
              {
                query: {
                  day_start_date_in_values: chunk.join(','),
                  block_count_gt: 0,
                  page_size: PAGE_SIZE,
                  order_by:
                    'day_start_date, slot_in_epoch_group, is_self_build, builder_index, payload_outcome, is_seen, bucket_lower_ms',
                },
              },
              'fct_block_payload_first_seen_histogram_by_builder_daily',
              signal
            )
          )
        ),
        fetchAllPages<DimBuilder>(
          dimBuilderServiceList,
          { query: { builder_index_gte: 0, order_by: 'builder_index', page_size: PAGE_SIZE } },
          'dim_builder',
          signal
        ),
      ]);
      return { rows: rows.flat(), builders };
    },
    enabled: enabled && !!network && days.length > 0,
    retry: GLAMSTERDAM_RETRY,
  });
  const operatorOf = useMemo(
    () => operatorsOf(data?.builders ?? [], currentNetwork?.genesis_time ?? 0),
    [data?.builders, currentNetwork?.genesis_time]
  );
  return { rows: data?.rows ?? [], operatorOf, isLoading, error };
}
