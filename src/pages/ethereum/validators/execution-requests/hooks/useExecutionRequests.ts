import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { fctExecutionRequestOutcomeDailyServiceList, fctExecutionRequestOutcomeServiceList } from '@/api/sdk.gen';
import type { FctExecutionRequestOutcome, FctExecutionRequestOutcomeDaily } from '@/api/types.gen';
import { useNetwork } from '@/hooks/useNetwork';
import { fetchAllPages } from '@/utils/api-pagination';
import { GLAMSTERDAM_RETRY } from '@/utils/glamsterdam';
import { currentUtcDate } from '@/utils/time';

const DAY = 86_400;

/**
 * Execution layer requests over `days`, consecutive UTC dates oldest first: the daily outcome rows, and every rejected
 * withdrawal and consolidation request for the sender table, each read across all pages. The daily table is small, so
 * it is read whole and the caller keeps the days it shows. The daily rows count a request on the day its outcome was
 * decided, the rejected rows by the slot that included it; the two differ by at most one epoch. Keeps the previous
 * range on screen while the next loads.
 */
export function useExecutionRequests(days: string[]): {
  daily: FctExecutionRequestOutcomeDaily[];
  rejected: FctExecutionRequestOutcome[];
  isLoading: boolean;
  error: Error | null;
} {
  const { currentNetwork } = useNetwork();
  const first = days[0];
  const last = days.at(-1);
  const enabled = !!currentNetwork && !!first && !!last;
  const today = currentUtcDate();
  const daily = useQuery({
    queryKey: ['execution-requests', 'daily', currentNetwork?.name, today],
    queryFn: ({ signal }) =>
      fetchAllPages<FctExecutionRequestOutcomeDaily>(
        fctExecutionRequestOutcomeDailyServiceList,
        {
          query: {
            day_start_date_ne: today,
            request_type_ne: 'deposit',
            order_by: 'day_start_date, request_type, status, rejection_reason',
            page_size: 10_000,
          },
        },
        'fct_execution_request_outcome_daily',
        signal
      ),
    enabled,
    retry: GLAMSTERDAM_RETRY,
  });
  const from = first ? Date.parse(`${first}T00:00:00Z`) / 1000 : 0;
  const to = last ? Date.parse(`${last}T00:00:00Z`) / 1000 + DAY : 0;
  const rejected = useQuery({
    queryKey: ['execution-requests', 'rejected', currentNetwork?.name, from, to],
    queryFn: ({ signal }) =>
      fetchAllPages<FctExecutionRequestOutcome>(
        fctExecutionRequestOutcomeServiceList,
        {
          query: {
            slot_start_date_time_gte: from,
            slot_start_date_time_lt: to,
            status_eq: 'rejected',
            request_type_ne: 'deposit',
            order_by: 'slot_start_date_time, request_type, position_in_block',
            page_size: 10_000,
          },
        },
        'fct_execution_request_outcome',
        signal
      ),
    enabled,
    retry: GLAMSTERDAM_RETRY,
    placeholderData: keepPreviousData,
  });

  return {
    daily: daily.data ?? [],
    rejected: rejected.data ?? [],
    isLoading: daily.isLoading || rejected.isLoading,
    error: (daily.error ?? rejected.error ?? null) as Error | null,
  };
}
