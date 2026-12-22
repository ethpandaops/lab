import { keepPreviousData, useQuery } from '@tanstack/react-query';

import {
  fctExecutionGasDimensionDailyServiceListOptions,
  fctExecutionGasDimensionHourlyServiceListOptions,
  fctExecutionStateSizeDailyServiceListOptions,
} from '@/api/@tanstack/react-query.gen';
import type {
  FctExecutionGasDimensionDaily,
  FctExecutionGasDimensionHourly,
  FctExecutionStateSizeDaily,
} from '@/api/types.gen';
import {
  GLAMSTERDAM_RETRY,
  hourBounds,
  isHourly,
  shiftDay,
  spanDays,
  withoutNewestHour,
  type BucketSpan,
} from '@/utils/glamsterdam';

/**
 * The execution and state gas split over `span`, one row a day or, for a span of hours, an hour, leaving out those
 * without a block with a split, which the table keeps as zeros. For days, also the state size snapshots from the day
 * before the span on, for the measured growth beside it; state size has no hourly snapshots. Disabled without a span;
 * keeps the previous range on screen while the next loads.
 */
export function useGasDimensionDays(span: BucketSpan | null): {
  dimensions: (FctExecutionGasDimensionDaily | FctExecutionGasDimensionHourly)[];
  stateSizes: FctExecutionStateSizeDaily[];
  isLoading: boolean;
  error: Error | null;
} {
  const hourly = !!span && isHourly(span);
  const daily = !!span && !hourly;
  const days = daily ? spanDays(span).join(',') : undefined;
  const byDay = useQuery({
    ...fctExecutionGasDimensionDailyServiceListOptions({
      query: daily ? { day_start_date_in_values: days, order_by: 'day_start_date', page_size: 10_000 } : undefined,
    }),
    enabled: daily,
    placeholderData: keepPreviousData,
    retry: GLAMSTERDAM_RETRY,
  });
  const byHour = useQuery({
    ...fctExecutionGasDimensionHourlyServiceListOptions({
      query: span && hourly ? { ...hourBounds(span), order_by: 'hour_start_date_time', page_size: 10_000 } : undefined,
    }),
    enabled: hourly,
    placeholderData: keepPreviousData,
    retry: GLAMSTERDAM_RETRY,
  });
  const stateSizes = useQuery({
    ...fctExecutionStateSizeDailyServiceListOptions({
      query: daily
        ? {
            day_start_date_in_values: spanDays({ from: shiftDay(span.from, -1), to: span.to }).join(','),
            order_by: 'day_start_date',
            page_size: 10_000,
          }
        : undefined,
    }),
    enabled: daily,
    placeholderData: keepPreviousData,
    retry: GLAMSTERDAM_RETRY,
  });

  const rows = hourly
    ? withoutNewestHour(byHour.data?.fct_execution_gas_dimension_hourly ?? [])
    : (byDay.data?.fct_execution_gas_dimension_daily ?? []);
  const dimensions = hourly ? byHour : byDay;
  return {
    dimensions: rows.filter(d => (d.no_split_block_count ?? 0) < (d.block_count ?? 0)),
    stateSizes: daily ? (stateSizes.data?.fct_execution_state_size_daily ?? []) : [],
    isLoading: dimensions.isLoading || (daily && stateSizes.isLoading),
    error: (dimensions.error ?? (daily ? stateSizes.error : null)) as Error | null,
  };
}
