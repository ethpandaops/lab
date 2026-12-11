import { keepPreviousData, useQuery } from '@tanstack/react-query';

import {
  fctTransactionFailureDailyServiceListOptions,
  fctTransactionFailureHourlyServiceListOptions,
} from '@/api/@tanstack/react-query.gen';
import type { FctTransactionFailureDaily, FctTransactionFailureHourly } from '@/api/types.gen';
import {
  GLAMSTERDAM_RETRY,
  hourBounds,
  isHourly,
  spanDays,
  withoutNewestHour,
  type BucketSpan,
} from '@/utils/glamsterdam';

/**
 * The network's failure rollup, one row a day: over `span`, or every day it holds before `today` when `span` is
 * `'all'`; or one row an hour for a span of hours. Disabled with null; keeps the previous range on screen while the
 * next loads.
 */
export function useFailureDays(
  span: BucketSpan | 'all' | null,
  today: string
): {
  rows: (FctTransactionFailureDaily | FctTransactionFailureHourly)[];
  isLoading: boolean;
  error: Error | null;
} {
  const hours = span && span !== 'all' && isHourly(span) ? span : null;
  const days = span && !hours ? span : null;
  const daily = useQuery({
    ...fctTransactionFailureDailyServiceListOptions({
      query:
        days === 'all'
          ? { day_start_date_ne: today, order_by: 'day_start_date', page_size: 10_000 }
          : days
            ? { day_start_date_in_values: spanDays(days).join(','), order_by: 'day_start_date', page_size: 1_000 }
            : undefined,
    }),
    enabled: days !== null,
    retry: GLAMSTERDAM_RETRY,
    placeholderData: keepPreviousData,
  });
  const hourly = useQuery({
    ...fctTransactionFailureHourlyServiceListOptions({
      query: hours ? { ...hourBounds(hours), order_by: 'hour_start_date_time', page_size: 1_000 } : undefined,
    }),
    enabled: hours !== null,
    retry: GLAMSTERDAM_RETRY,
    placeholderData: keepPreviousData,
  });
  const query = hours ? hourly : daily;
  return {
    rows: hours
      ? withoutNewestHour(hourly.data?.fct_transaction_failure_hourly ?? [])
      : (daily.data?.fct_transaction_failure_daily ?? []),
    isLoading: query.isLoading,
    error: query.error as Error | null,
  };
}
