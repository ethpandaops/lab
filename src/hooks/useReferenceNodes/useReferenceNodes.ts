import { useQuery } from '@tanstack/react-query';
import { fctEngineNewPayloadByElClientHourlyServiceListOptions } from '@/api/@tanstack/react-query.gen';
import { fctEngineNewPayloadByElClientHourlyServiceList } from '@/api/sdk.gen';
import { REFERENCE_NODE_CLASS } from '@/constants';
import { useNetwork } from '@/hooks/useNetwork';

const QUERY = { hour_start_date_time_gte: 0, node_class_eq: REFERENCE_NODE_CLASS, page_size: 1 };

/** How long one read may take before it counts as failed, so a page with nothing to show never waits on it for long */
const TIME_LIMIT_MS = 5000;

/**
 * Whether the network has reference Xatu nodes: whether any hour, ever, has timings from one. Only an answer without
 * any counts as having none. While it loads, or if the read fails, the network counts as having them, which leaves the
 * filter for the reader to turn off. `isLoading` covers only the first answer, so a retry never hides a page again.
 */
export function useReferenceNodes(): { hasReferenceNodes: boolean; isLoading: boolean } {
  const { currentNetwork } = useNetwork();
  const { data, isFetched } = useQuery({
    queryKey: fctEngineNewPayloadByElClientHourlyServiceListOptions({ query: QUERY }).queryKey,
    queryFn: async ({ signal }) => {
      const controller = new AbortController();
      const abort = (): void => controller.abort();
      signal.addEventListener('abort', abort);
      const timer = setTimeout(abort, TIME_LIMIT_MS);
      try {
        const { data } = await fctEngineNewPayloadByElClientHourlyServiceList({
          query: QUERY,
          signal: controller.signal,
          throwOnError: true,
        });
        return data;
      } finally {
        clearTimeout(timer);
        signal.removeEventListener('abort', abort);
      }
    },
    enabled: !!currentNetwork,
    // A new network's reference nodes can start after the reader opens a page
    staleTime: query => (query.state.data?.fct_engine_new_payload_by_el_client_hourly?.length ? Infinity : 5 * 60_000),
    retry: 1,
  });
  return {
    hasReferenceNodes: !data || (data.fct_engine_new_payload_by_el_client_hourly ?? []).length > 0,
    isLoading: !isFetched,
  };
}
