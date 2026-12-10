import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { fctBuilderRegistryDailyServiceListOptions } from '@/api/@tanstack/react-query.gen';
import { fctBuilderPerformanceDailyServiceList } from '@/api/sdk.gen';
import type { FctBuilderPerformanceDaily, FctBuilderRegistryDaily } from '@/api/types.gen';
import { useNetwork } from '@/hooks/useNetwork';
import { fetchAllPages } from '@/utils/api-pagination';
import { GLAMSTERDAM_RETRY, spanDays, type DaySpan } from '@/utils/glamsterdam';

/**
 * Every builder's daily record and the daily builder registry over `span`, oldest first. The record has a row per
 * builder a day, so it reads every page. Disabled without a span; keeps the previous range on screen while the next
 * loads.
 */
export function useBuilderDays(span: DaySpan | null): {
  performance: FctBuilderPerformanceDaily[];
  registry: FctBuilderRegistryDaily[];
  isLoading: boolean;
  error: Error | null;
} {
  const { currentNetwork } = useNetwork();
  const days = span ? spanDays(span).join(',') : undefined;
  const performance = useQuery({
    queryKey: ['builders', 'performance', currentNetwork?.name, days],
    queryFn: ({ signal }) =>
      fetchAllPages<FctBuilderPerformanceDaily>(
        fctBuilderPerformanceDailyServiceList,
        {
          query: {
            day_start_date_in_values: days,
            order_by: 'day_start_date, is_self_build, builder_index',
            page_size: 10_000,
          },
        },
        'fct_builder_performance_daily',
        signal
      ),
    enabled: !!span && !!currentNetwork,
    placeholderData: keepPreviousData,
    retry: GLAMSTERDAM_RETRY,
  });
  const registry = useQuery({
    ...fctBuilderRegistryDailyServiceListOptions({
      query: span ? { day_start_date_in_values: days, order_by: 'day_start_date', page_size: 10_000 } : undefined,
    }),
    enabled: !!span,
    placeholderData: keepPreviousData,
    retry: GLAMSTERDAM_RETRY,
  });

  return {
    performance: performance.data ?? [],
    registry: registry.data?.fct_builder_registry_daily ?? [],
    isLoading: performance.isLoading || registry.isLoading,
    error: (performance.error ?? registry.error) as Error | null,
  };
}
