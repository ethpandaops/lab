import { keepPreviousData, useQuery } from '@tanstack/react-query';

import {
  fctBlockAccessListDailyServiceListOptions,
  fctBlockAccessListHourlyServiceListOptions,
} from '@/api/@tanstack/react-query.gen';
import type { FctBlockAccessListDaily, FctBlockAccessListHourly } from '@/api/types.gen';
import {
  GLAMSTERDAM_RETRY,
  hourBounds,
  isHourly,
  spanDays,
  withoutNewestHour,
  type BucketSpan,
} from '@/utils/glamsterdam';

/**
 * Block access list size, write-independent transactions and critical path over `span`, one row a day or, for a span
 * of hours, an hour. Disabled without a span.
 */
export function useAccessListDays(span: BucketSpan | null): {
  days: (FctBlockAccessListDaily | FctBlockAccessListHourly)[];
  isLoading: boolean;
  error: Error | null;
} {
  const hourly = !!span && isHourly(span);
  const daily = useQuery({
    ...fctBlockAccessListDailyServiceListOptions({
      query:
        span && !hourly
          ? { day_start_date_in_values: spanDays(span).join(','), order_by: 'day_start_date', page_size: 10_000 }
          : undefined,
    }),
    enabled: !!span && !hourly,
    placeholderData: keepPreviousData,
    retry: GLAMSTERDAM_RETRY,
  });
  const byHour = useQuery({
    ...fctBlockAccessListHourlyServiceListOptions({
      query: span && hourly ? { ...hourBounds(span), order_by: 'hour_start_date_time', page_size: 10_000 } : undefined,
    }),
    enabled: hourly,
    placeholderData: keepPreviousData,
    retry: GLAMSTERDAM_RETRY,
  });
  const query = hourly ? byHour : daily;
  return {
    days: hourly
      ? withoutNewestHour(byHour.data?.fct_block_access_list_hourly ?? [])
      : (daily.data?.fct_block_access_list_daily ?? []),
    isLoading: query.isLoading,
    error: query.error as Error | null,
  };
}
