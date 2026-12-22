import { useQuery } from '@tanstack/react-query';
import { fctExecutionGasLimitHourlyServiceList } from '@/api/sdk.gen';
import { useNetwork } from '@/hooks/useNetwork';
import { completeBucketEnd } from '@/utils/time';

const WEEK_SECONDS = 7 * 86_400;

/**
 * The network's block gas limit: the highest of its latest hour with blocks. `isUnavailable` tells a failed read, which
 * keeps retrying, or a network without gas limit data from one still loading.
 */
export function useGasLimit(): { gasLimit: number | undefined; isUnavailable: boolean } {
  const { currentNetwork } = useNetwork();
  const from = completeBucketEnd('hour') - WEEK_SECONDS;
  const { data, failureReason } = useQuery({
    queryKey: ['gas-limit', currentNetwork?.name, from],
    queryFn: async ({ signal }) => {
      const { data } = await fctExecutionGasLimitHourlyServiceList({
        query: { hour_start_date_time_gte: from, order_by: 'hour_start_date_time desc', page_size: 1 },
        signal,
        throwOnError: true,
      });
      return data;
    },
    enabled: !!currentNetwork,
  });
  const gasLimit = data?.fct_execution_gas_limit_hourly?.[0]?.max_gas_limit || undefined;
  return { gasLimit, isUnavailable: !gasLimit && (data !== undefined || failureReason !== null) };
}
