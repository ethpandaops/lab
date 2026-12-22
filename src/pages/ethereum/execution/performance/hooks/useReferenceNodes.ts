import { useQuery } from '@tanstack/react-query';
import { fctEngineNewPayloadByElClientDailyServiceListOptions } from '@/api/@tanstack/react-query.gen';
import { useNetwork } from '@/hooks/useNetwork';
import { REFERENCE_NODE_CLASS } from '@/pages/ethereum/clients/constants';
import { currentUtcDate } from '@/utils/time';

/**
 * Whether the network has reference Xatu nodes: whether any complete day has timings from one. A failed read counts as
 * having them, which leaves the filter for the reader to turn off.
 */
export function useReferenceNodes(): { hasReferenceNodes: boolean; isLoading: boolean } {
  const { currentNetwork } = useNetwork();
  const { data, isLoading } = useQuery({
    ...fctEngineNewPayloadByElClientDailyServiceListOptions({
      query: { day_start_date_ne: currentUtcDate(), node_class_eq: REFERENCE_NODE_CLASS, page_size: 1 },
    }),
    enabled: !!currentNetwork,
    staleTime: Infinity,
    retry: 2,
  });
  return {
    hasReferenceNodes: !data || (data.fct_engine_new_payload_by_el_client_daily ?? []).length > 0,
    isLoading,
  };
}
