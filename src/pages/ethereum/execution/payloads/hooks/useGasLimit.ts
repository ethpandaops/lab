import { useQuery } from '@tanstack/react-query';
import { fctExecutionGasLimitHourlyServiceListOptions } from '@/api/@tanstack/react-query.gen';
import { useNetwork } from '@/hooks/useNetwork';
import { completeBucketEnd } from '@/utils/time';

const WEEK_SECONDS = 7 * 86_400;

/** The network's block gas limit: the highest of its latest hour with blocks, or undefined until that is known */
export function useGasLimit(): number | undefined {
  const { currentNetwork } = useNetwork();
  const { data } = useQuery({
    ...fctExecutionGasLimitHourlyServiceListOptions({
      query: {
        hour_start_date_time_gte: completeBucketEnd('hour') - WEEK_SECONDS,
        order_by: 'hour_start_date_time desc',
        page_size: 1,
      },
    }),
    enabled: !!currentNetwork,
  });
  return data?.fct_execution_gas_limit_hourly?.[0]?.max_gas_limit || undefined;
}
