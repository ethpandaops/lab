import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { fctBlockAccessListDailyServiceListOptions } from '@/api/@tanstack/react-query.gen';
import type { FctBlockAccessListDaily } from '@/api/types.gen';
import { GLAMSTERDAM_RETRY, spanDays, type DaySpan } from '@/utils/glamsterdam';

/** Daily block access list size, write-independent transactions and critical path over `span`. Disabled without a span. */
export function useAccessListDays(span: DaySpan | null): {
  days: FctBlockAccessListDaily[];
  isLoading: boolean;
  error: Error | null;
} {
  const query = useQuery({
    ...fctBlockAccessListDailyServiceListOptions({
      query: span
        ? { day_start_date_in_values: spanDays(span).join(','), order_by: 'day_start_date', page_size: 10_000 }
        : undefined,
    }),
    enabled: !!span,
    placeholderData: keepPreviousData,
    retry: GLAMSTERDAM_RETRY,
  });
  return {
    days: query.data?.fct_block_access_list_daily ?? [],
    isLoading: query.isLoading,
    error: query.error as Error | null,
  };
}
