import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { DimBuilder, FctBuilderPerformanceDaily, FctSlotPayloadOutcome } from '@/api/types.gen';
import {
  dimBuilderServiceList,
  fctBuilderPerformanceDailyServiceList,
  fctSlotPayloadOutcomeServiceList,
} from '@/api/sdk.gen';
import { useNetwork } from '@/hooks/useNetwork';
import { fetchAllPages } from '@/utils/api-pagination';
import { GLAMSTERDAM_RETRY, glamsterdamActivation } from '@/utils/glamsterdam';
import { operatorsOf } from '@/pages/ethereum/consensus/builders/utils/builders';
import {
  BUILDER_DAYS_TABLE,
  BUILDER_TABLE,
  PAGE_SIZE,
  SLOT_TABLE,
} from '@/pages/ethereum/consensus/epoch-boundary/constants';
import {
  newestBySlot,
  payloadSenders,
  type PayloadSender,
} from '@/pages/ethereum/consensus/epoch-boundary/utils/epoch-boundary';

const DAY_SECONDS = 86_400;

/** Days of slots 0 and 1 (450 a day) that fit one page, so a long window reads its pages in parallel */
const CHUNK_SECONDS = Math.floor(PAGE_SIZE / 450) * DAY_SECONDS;

/**
 * Who had to publish the payloads of the window's canonical Gloas blocks, and how many were left empty, at slot 0 and
 * slots 2–31. Reads nothing unless `enabled`, as no payload travels apart from its block before the fork.
 */
export function usePayloadSenders(
  days: string[],
  enabled: boolean
): { senders: PayloadSender[]; isLoading: boolean; error: Error | null } {
  const { currentNetwork } = useNetwork();
  const network = currentNetwork?.name;
  const activation = glamsterdamActivation(currentNetwork);
  const gloasDays = activation ? days.filter(day => day >= activation.day) : [];
  const firstDay = gloasDays[0];
  const lastDay = gloasDays[gloasDays.length - 1];
  const from = Math.max(activation?.timestamp ?? 0, Date.parse(`${firstDay}T00:00:00Z`) / 1000);
  const to = Date.parse(`${lastDay}T00:00:00Z`) / 1000 + DAY_SECONDS;
  const active = enabled && !!network && !!firstDay;

  const { data, isLoading, error } = useQuery({
    queryKey: ['epoch-boundary', network, 'payload-senders', firstDay, lastDay],
    queryFn: async ({ signal }) => {
      const [firstSlots, builderDays, builders] = await Promise.all([
        Promise.all(
          Array.from({ length: Math.ceil((to - from) / CHUNK_SECONDS) }, (_, i) => from + i * CHUNK_SECONDS).map(
            start =>
              fetchAllPages<FctSlotPayloadOutcome>(
                fctSlotPayloadOutcomeServiceList,
                {
                  query: {
                    slot_start_date_time_gte: start,
                    slot_start_date_time_lt: Math.min(start + CHUNK_SECONDS, to),
                    slot_in_epoch_in_values: '0,1',
                    proposal_status_eq: 'canonical',
                    page_size: PAGE_SIZE,
                    order_by: 'slot_start_date_time asc',
                  },
                },
                SLOT_TABLE,
                signal
              )
          )
        ),
        fetchAllPages<FctBuilderPerformanceDaily>(
          fctBuilderPerformanceDailyServiceList,
          {
            query: {
              day_start_date_in_values: gloasDays.join(','),
              page_size: PAGE_SIZE,
              order_by: 'day_start_date, is_self_build, builder_index',
            },
          },
          BUILDER_DAYS_TABLE,
          signal
        ),
        fetchAllPages<DimBuilder>(
          dimBuilderServiceList,
          { query: { builder_index_gte: 0, page_size: PAGE_SIZE, order_by: 'builder_index' } },
          BUILDER_TABLE,
          signal
        ),
      ]);
      return { firstSlots: [...newestBySlot(firstSlots.flat()).values()], builderDays, builders };
    },
    enabled: active,
    retry: GLAMSTERDAM_RETRY,
  });

  const senders = useMemo(
    () =>
      data
        ? payloadSenders(
            data.firstSlots,
            data.builderDays,
            operatorsOf(data.builders, currentNetwork?.genesis_time ?? 0)
          )
        : [],
    [data, currentNetwork?.genesis_time]
  );
  return { senders, isLoading, error };
}
