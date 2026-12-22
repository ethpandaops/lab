import { useQuery } from '@tanstack/react-query';
import { fctCustodyProbeByAsnDailyServiceList } from '@/api/sdk.gen';
import type { FctCustodyProbeByAsnDaily } from '@/api/types.gen';
import { useNetwork } from '@/hooks/useNetwork';
import {
  summariseHosting,
  type HostingSummary,
} from '@/pages/ethereum/data-availability/custody/utils/hosting-networks';
import { fetchAllPages } from '@/utils/api-pagination';
import { completeUtcDays } from '@/utils/time';

/** Complete UTC days the hosting networks are compared over */
const HOSTING_DAYS = 30;

/** Custody probes of the last `HOSTING_DAYS` complete UTC days, summarised by the network each probed peer runs on */
export function useHostingNetworks(): {
  data: HostingSummary | undefined;
  isLoading: boolean;
  error: Error | null;
} {
  const { currentNetwork } = useNetwork();
  const days = completeUtcDays(HOSTING_DAYS).join(',');
  const { data, isLoading, error } = useQuery({
    queryKey: ['custody', 'hosting-networks', currentNetwork?.name, days],
    queryFn: async ({ signal }) =>
      summariseHosting(
        await fetchAllPages<FctCustodyProbeByAsnDaily>(
          fctCustodyProbeByAsnDailyServiceList,
          {
            query: {
              day_start_date_in_values: days,
              order_by: 'day_start_date asc, autonomous_system_number asc, autonomous_system_organization asc',
              page_size: 10_000,
            },
          },
          'fct_custody_probe_by_asn_daily',
          signal
        )
      ),
    enabled: !!currentNetwork,
    retry: 2,
  });
  return { data, isLoading, error };
}
