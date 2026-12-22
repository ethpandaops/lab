import { useQuery } from '@tanstack/react-query';
import type { FctBlockFirstSeenHistogramBySlotInEpochDaily } from '@/api/types.gen';
import { fctBlockFirstSeenHistogramBySlotInEpochDailyServiceList } from '@/api/sdk.gen';
import { useNetwork } from '@/hooks/useNetwork';
import { fetchAllPages } from '@/utils/api-pagination';
import { GLAMSTERDAM_RETRY } from '@/utils/glamsterdam';
import { ARRIVAL_HISTOGRAM_TABLE, PAGE_SIZE } from '@/pages/ethereum/consensus/epoch-boundary/constants';

/** Days one histogram request reads, whose rows fit a page, so a long window loads in parallel */
const DAYS_PER_REQUEST = 40;

/** Blocks at slot 0 and slots 2–31 by when they reached beacon nodes, per day of the window */
export function useSlotZeroArrivals(days: string[]): {
  data: FctBlockFirstSeenHistogramBySlotInEpochDaily[] | undefined;
  isLoading: boolean;
  error: Error | null;
} {
  const network = useNetwork().currentNetwork?.name;
  const { data, isLoading, error } = useQuery({
    queryKey: ['epoch-boundary', network, 'slot-zero-arrivals', days[0], days.at(-1)],
    queryFn: async ({ signal }): Promise<FctBlockFirstSeenHistogramBySlotInEpochDaily[]> => {
      const chunks = Array.from({ length: Math.ceil(days.length / DAYS_PER_REQUEST) }, (_, i) =>
        days.slice(i * DAYS_PER_REQUEST, (i + 1) * DAYS_PER_REQUEST)
      );
      const histogram = await Promise.all(
        chunks.map(chunk =>
          fetchAllPages<FctBlockFirstSeenHistogramBySlotInEpochDaily>(
            fctBlockFirstSeenHistogramBySlotInEpochDailyServiceList,
            {
              query: {
                day_start_date_in_values: chunk.join(','),
                slot_in_epoch_group_in_values: '0,2-31',
                block_count_gt: 0,
                order_by: 'day_start_date asc, slot_in_epoch_group asc, proposal_status asc, bucket_lower_ms asc',
                page_size: PAGE_SIZE,
              },
            },
            ARRIVAL_HISTOGRAM_TABLE,
            signal
          )
        )
      );
      return histogram.flat();
    },
    enabled: !!network && days.length > 0,
    retry: GLAMSTERDAM_RETRY,
  });
  return { data, isLoading, error };
}
