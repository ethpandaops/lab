import { useQuery } from '@tanstack/react-query';
import type { FctBlockFirstSeenAtEpochStart, FctBlockFirstSeenHistogramBySlotInEpochDaily } from '@/api/types.gen';
import {
  fctBlockFirstSeenAtEpochStartServiceList,
  fctBlockFirstSeenHistogramBySlotInEpochDailyServiceList,
} from '@/api/sdk.gen';
import { useNetwork } from '@/hooks/useNetwork';
import { fetchAllPages } from '@/utils/api-pagination';
import { GLAMSTERDAM_RETRY } from '@/utils/glamsterdam';
import {
  ARRIVAL_HISTOGRAM_TABLE,
  EPOCH_START_TABLE,
  PAGE_SIZE,
} from '@/pages/ethereum/consensus/epoch-boundary/constants';

const DAY_SECONDS = 86_400;

/** Days one histogram request reads, whose rows fit a page, so a long window loads in parallel */
const DAYS_PER_REQUEST = 40;

export interface SlotZeroArrivals {
  /** Slot-0 blocks the operator proposed */
  blocks: FctBlockFirstSeenAtEpochStart[];
  /** Blocks at slot 0 and slots 2–31 by when they reached beacon nodes, per day */
  histogram: FctBlockFirstSeenHistogramBySlotInEpochDaily[];
}

/** When the window's blocks reached beacon nodes: one operator's slot-0 blocks one by one, and every block by day */
export function useSlotZeroArrivals(
  days: string[],
  operator: string | undefined
): { data: SlotZeroArrivals | undefined; isLoading: boolean; error: Error | null } {
  const network = useNetwork().currentNetwork?.name;
  const { data, isLoading, error } = useQuery({
    queryKey: ['epoch-boundary', network, 'slot-zero-arrivals', days[0], days.at(-1), operator],
    queryFn: async ({ signal }): Promise<SlotZeroArrivals> => {
      const start = (day: string | undefined): number => Date.parse(`${day}T00:00:00Z`) / 1000;
      const chunks = Array.from({ length: Math.ceil(days.length / DAYS_PER_REQUEST) }, (_, i) =>
        days.slice(i * DAYS_PER_REQUEST, (i + 1) * DAYS_PER_REQUEST)
      );
      const [blocks, histogram] = await Promise.all([
        operator
          ? fetchAllPages<FctBlockFirstSeenAtEpochStart>(
              fctBlockFirstSeenAtEpochStartServiceList,
              {
                query: {
                  slot_start_date_time_gte: start(days[0]),
                  slot_start_date_time_lt: start(days.at(-1)) + DAY_SECONDS,
                  operator_organisation_eq: operator,
                  order_by: 'slot_start_date_time asc, block_root asc',
                  page_size: PAGE_SIZE,
                },
              },
              EPOCH_START_TABLE,
              signal
            )
          : [],
        Promise.all(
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
        ),
      ]);
      return { blocks, histogram: histogram.flat() };
    },
    enabled: !!network && days.length > 0,
    retry: GLAMSTERDAM_RETRY,
  });
  return { data, isLoading, error };
}
