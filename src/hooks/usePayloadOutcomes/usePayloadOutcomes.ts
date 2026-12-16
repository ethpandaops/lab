import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import type { FctSlotPayloadOutcome, FctSlotPayloadOutcomeServiceListError } from '@/api';
import { fctSlotPayloadOutcomeServiceListOptions } from '@/api/@tanstack/react-query.gen';
import { useNetwork } from '@/hooks/useNetwork';
import { GLAMSTERDAM_RETRY } from '@/utils/glamsterdam';
import { slotToTimestamp } from '@/utils/beacon';

/** Read a bounded window of at most 64 epochs. Refresh while canonical rows are still arriving. */
export function usePayloadOutcomes(
  startSlot: number,
  count: number,
  enabled = true
): UseQueryResult<FctSlotPayloadOutcome[], FctSlotPayloadOutcomeServiceListError> {
  const { currentNetwork } = useNetwork();
  const genesis = currentNetwork?.genesis_time ?? 0;
  return useQuery({
    ...fctSlotPayloadOutcomeServiceListOptions({
      query: {
        slot_start_date_time_gte: slotToTimestamp(startSlot, genesis),
        slot_start_date_time_lt: slotToTimestamp(startSlot + count, genesis),
        page_size: count,
        order_by: 'slot_start_date_time asc',
      },
    }),
    retry: GLAMSTERDAM_RETRY,
    enabled: enabled && !!currentNetwork && count > 0,
    refetchInterval: query => {
      const rows = query.state.data?.fct_slot_payload_outcome;
      return rows && rows.length < count ? 60_000 : false;
    },
    select: response => response.fct_slot_payload_outcome ?? [],
  });
}
