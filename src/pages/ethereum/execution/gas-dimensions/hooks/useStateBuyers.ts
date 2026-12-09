import { useQuery } from '@tanstack/react-query';

import { fctContractStateCreationDailyServiceListOptions } from '@/api/@tanstack/react-query.gen';
import type { FctContractStateCreationDaily } from '@/api/types.gen';

/** The recipients whose transactions paid the most state gas on `day`, most first. Disabled without a day. */
export function useStateBuyers(
  day: string | null,
  limit = 20
): { buyers: FctContractStateCreationDaily[]; isLoading: boolean; error: Error | null } {
  const query = useQuery({
    ...fctContractStateCreationDailyServiceListOptions({
      query: day ? { day_start_date_eq: day, order_by: 'state_gas_used desc', page_size: limit } : undefined,
    }),
    enabled: !!day,
  });
  return {
    buyers: query.data?.fct_contract_state_creation_daily ?? [],
    isLoading: query.isLoading,
    error: query.error as Error | null,
  };
}
