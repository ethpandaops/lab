import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { fctTransactionFailureDailyServiceListOptions } from '@/api/@tanstack/react-query.gen';
import type { FctTransactionFailureDaily } from '@/api/types.gen';
import { GLAMSTERDAM_RETRY, spanDays, type DaySpan } from '@/utils/glamsterdam';

/**
 * The network's daily failure rollup, one row a day: over `span`, or every day it holds before `today` when `span`
 * is `'all'`. Disabled with null; keeps the previous range on screen while the next loads.
 */
export function useFailureDays(
  span: DaySpan | 'all' | null,
  today: string
): {
  rows: FctTransactionFailureDaily[];
  isLoading: boolean;
  error: Error | null;
} {
  const query = useQuery({
    ...fctTransactionFailureDailyServiceListOptions({
      query:
        span === 'all'
          ? { day_start_date_ne: today, order_by: 'day_start_date', page_size: 10_000 }
          : span
            ? { day_start_date_in_values: spanDays(span).join(','), order_by: 'day_start_date', page_size: 1_000 }
            : undefined,
    }),
    enabled: span !== null,
    retry: GLAMSTERDAM_RETRY,
    placeholderData: keepPreviousData,
  });
  return {
    rows: query.data?.fct_transaction_failure_daily ?? [],
    isLoading: query.isLoading,
    error: query.error as Error | null,
  };
}
