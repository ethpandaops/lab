import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { fctBuilderRegistryDailyServiceListOptions } from '@/api/@tanstack/react-query.gen';
import { dimBuilderServiceList, fctBuilderPerformanceDailyServiceList } from '@/api/sdk.gen';
import type { DimBuilder, FctBuilderPerformanceDaily, FctBuilderRegistryDaily } from '@/api/types.gen';
import { useNetwork } from '@/hooks/useNetwork';
import { fetchAllPages } from '@/utils/api-pagination';
import { GLAMSTERDAM_RETRY, spanDays, type DaySpan } from '@/utils/glamsterdam';

/**
 * Every builder's daily record and the daily builder registry over `span`, oldest first, and every builder's operator
 * from `dim_builder`. The record has a row per builder a day, so it reads every page. Disabled without a span; keeps
 * the previous range on screen while the next loads, but never another network's records. `builders` is empty while
 * `dim_builder` has no rows on the network or can't be read, so the page names builders by index instead of failing,
 * and once it has failed the page stops waiting for it.
 */
export function useBuilderDays(span: DaySpan | null): {
  performance: FctBuilderPerformanceDaily[];
  registry: FctBuilderRegistryDaily[];
  builders: DimBuilder[];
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
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[2] === currentNetwork?.name ? previous : undefined,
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
  const builders = useQuery({
    queryKey: ['builders', 'operators', currentNetwork?.name],
    queryFn: ({ signal }) =>
      fetchAllPages<DimBuilder>(
        dimBuilderServiceList,
        { query: { builder_index_gte: 0, order_by: 'builder_index', page_size: 10_000 } },
        'dim_builder',
        signal
      ),
    enabled: !!span && !!currentNetwork,
    retry: 1,
  });

  return {
    performance: performance.data ?? [],
    registry: registry.data?.fct_builder_registry_daily ?? [],
    builders: builders.data ?? [],
    isLoading: performance.isLoading || registry.isLoading || (builders.isLoading && !builders.errorUpdateCount),
    error: (performance.error ?? registry.error) as Error | null,
  };
}
