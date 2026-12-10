import { keepPreviousData, useQuery } from '@tanstack/react-query';

import {
  fctExecutionGasDimensionDailyServiceListOptions,
  fctExecutionStateSizeDailyServiceListOptions,
} from '@/api/@tanstack/react-query.gen';
import type { FctExecutionGasDimensionDaily, FctExecutionStateSizeDaily } from '@/api/types.gen';
import { GLAMSTERDAM_RETRY, shiftDay, spanDays, type DaySpan } from '@/utils/glamsterdam';

/**
 * The daily execution and state gas split over `span`, leaving out days without a block with a split, which the
 * table keeps as zeros, and the state size snapshots from the day before it on, for the measured growth beside it. Disabled without a span; keeps the previous range on screen
 * while the next loads.
 */
export function useGasDimensionDays(span: DaySpan | null): {
  dimensions: FctExecutionGasDimensionDaily[];
  stateSizes: FctExecutionStateSizeDaily[];
  isLoading: boolean;
  error: Error | null;
} {
  const days = span ? spanDays(span).join(',') : undefined;
  const dimensions = useQuery({
    ...fctExecutionGasDimensionDailyServiceListOptions({
      query: span ? { day_start_date_in_values: days, order_by: 'day_start_date', page_size: 10_000 } : undefined,
    }),
    enabled: !!span,
    placeholderData: keepPreviousData,
    retry: GLAMSTERDAM_RETRY,
  });
  const stateSizes = useQuery({
    ...fctExecutionStateSizeDailyServiceListOptions({
      query: span
        ? {
            day_start_date_in_values: spanDays({ from: shiftDay(span.from, -1), to: span.to }).join(','),
            order_by: 'day_start_date',
            page_size: 10_000,
          }
        : undefined,
    }),
    enabled: !!span,
    placeholderData: keepPreviousData,
    retry: GLAMSTERDAM_RETRY,
  });

  return {
    dimensions: (dimensions.data?.fct_execution_gas_dimension_daily ?? []).filter(
      d => (d.no_split_block_count ?? 0) < (d.block_count ?? 0)
    ),
    stateSizes: stateSizes.data?.fct_execution_state_size_daily ?? [],
    isLoading: dimensions.isLoading || stateSizes.isLoading,
    error: (dimensions.error ?? stateSizes.error) as Error | null,
  };
}
