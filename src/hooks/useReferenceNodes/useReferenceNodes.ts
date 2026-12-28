import { useQuery } from '@tanstack/react-query';
import { fctEngineNewPayloadByElClientHourlyServiceListOptions } from '@/api/@tanstack/react-query.gen';
import { REFERENCE_NODE_CLASS } from '@/constants';
import { useNetwork } from '@/hooks/useNetwork';

/**
 * Whether the network has reference Xatu nodes: whether any hour, ever, has timings from one. Only an answer without
 * any counts as having none. While it loads, or if the read fails, the network counts as having them, which leaves the
 * filter for the reader to turn off. `isLoading` covers only the first answer, so a retry never hides a page again.
 */
export function useReferenceNodes(): { hasReferenceNodes: boolean; isLoading: boolean } {
  const { currentNetwork } = useNetwork();
  const { data, isFetched } = useQuery({
    ...fctEngineNewPayloadByElClientHourlyServiceListOptions({
      query: { hour_start_date_time_gte: 0, node_class_eq: REFERENCE_NODE_CLASS, page_size: 1 },
    }),
    enabled: !!currentNetwork,
    // A new network's reference nodes can start after the reader opens a page
    staleTime: query => (query.state.data?.fct_engine_new_payload_by_el_client_hourly?.length ? Infinity : 5 * 60_000),
    retry: 2,
  });
  return {
    hasReferenceNodes: !data || (data.fct_engine_new_payload_by_el_client_hourly ?? []).length > 0,
    isLoading: !isFetched,
  };
}
