import { useQuery } from '@tanstack/react-query';

import { fctTransactionStateGasByAddressDailyServiceListOptions } from '@/api/@tanstack/react-query.gen';
import type { FctTransactionStateGasByAddressDaily } from '@/api/types.gen';
import { GLAMSTERDAM_RETRY } from '@/utils/glamsterdam';

/** The 20 recipients whose transactions paid the most state gas on `day`, most first. Disabled without a day. */
export function useStateBuyers(day: string | null): {
  buyers: FctTransactionStateGasByAddressDaily[];
  isLoading: boolean;
  error: Error | null;
} {
  const query = useQuery({
    ...fctTransactionStateGasByAddressDailyServiceListOptions({
      query: day ? { day_start_date_eq: day, order_by: 'state_gas_used desc', page_size: 20 } : undefined,
    }),
    enabled: !!day,
    retry: GLAMSTERDAM_RETRY,
  });
  return {
    buyers: query.data?.fct_transaction_state_gas_by_address_daily ?? [],
    isLoading: query.isLoading,
    error: query.error as Error | null,
  };
}
