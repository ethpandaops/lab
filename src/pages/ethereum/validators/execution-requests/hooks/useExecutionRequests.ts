import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { fctExecutionRequestOutcomeDailyServiceListOptions } from '@/api/@tanstack/react-query.gen';
import { fctExecutionRequestOutcomeServiceList } from '@/api/sdk.gen';
import type { FctExecutionRequestOutcome, FctExecutionRequestOutcomeDaily } from '@/api/types.gen';
import { useNetwork } from '@/hooks/useNetwork';
import { fetchAllPages } from '@/utils/api-pagination';

/**
 * Execution layer requests over `days`, consecutive UTC dates oldest first: the daily outcome rows, and every rejected withdrawal and
 * consolidation request, read across all pages for the sender table. The daily rows count a request on the day its
 * outcome was decided, the rejected rows by the slot that included it; the two differ by at most one epoch. Keeps
 * the previous range on screen while the next loads.
 */
export function useExecutionRequests(
  days: string[],
  enabled: boolean
): {
  daily: FctExecutionRequestOutcomeDaily[];
  rejected: FctExecutionRequestOutcome[];
  isLoading: boolean;
  error: Error | null;
} {
  const { currentNetwork } = useNetwork();
  const first = days[0];
  const last = days.at(-1);
  const on = enabled && !!first && !!last;
  const daily = useQuery({
    ...fctExecutionRequestOutcomeDailyServiceListOptions({
      query: {
        day_start_date_in_values: days.join(','),
        request_type_ne: 'deposit',
        order_by: 'day_start_date, request_type, status, rejection_reason',
        page_size: 10_000,
      },
    }),
    enabled: on,
    placeholderData: keepPreviousData,
  });
  const fromSeconds = first ? Date.parse(`${first}T00:00:00Z`) / 1000 : 0;
  const toSeconds = last ? Date.parse(`${last}T00:00:00Z`) / 1000 + 86_400 : 0;
  const rejected = useQuery({
    queryKey: ['execution-requests', 'rejected', currentNetwork?.name, fromSeconds, toSeconds],
    queryFn: ({ signal }) =>
      fetchAllPages<FctExecutionRequestOutcome>(
        fctExecutionRequestOutcomeServiceList,
        {
          query: {
            slot_start_date_time_gte: fromSeconds,
            slot_start_date_time_lt: toSeconds,
            status_eq: 'rejected',
            request_type_ne: 'deposit',
            order_by: 'slot_start_date_time, request_type, position_in_block',
            page_size: 10_000,
          },
        },
        'fct_execution_request_outcome',
        signal
      ),
    enabled: on && !!currentNetwork,
    placeholderData: keepPreviousData,
  });

  return {
    daily: daily.data?.fct_execution_request_outcome_daily ?? [],
    rejected: rejected.data ?? [],
    isLoading: daily.isLoading || rejected.isLoading,
    error: (daily.error ?? rejected.error ?? null) as Error | null,
  };
}
