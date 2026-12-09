import { keepPreviousData, useQuery } from '@tanstack/react-query';

import {
  fctBuilderPerformanceDailyServiceListOptions,
  fctBuilderRegistryDailyServiceListOptions,
} from '@/api/@tanstack/react-query.gen';
import type { FctBuilderPerformanceDaily, FctBuilderRegistryDaily } from '@/api/types.gen';
import { spanDays, type DaySpan } from '@/utils/glamsterdam';

/**
 * Every builder's daily record and the daily builder registry over `span`, oldest first. Disabled without a span.
 * Keeps the previous range on screen while the next loads.
 */
export function useBuilderDays(span: DaySpan | null): {
  performance: FctBuilderPerformanceDaily[];
  registry: FctBuilderRegistryDaily[];
  isLoading: boolean;
  error: Error | null;
} {
  const query = span
    ? { day_start_date_in_values: spanDays(span).join(','), order_by: 'day_start_date', page_size: 10_000 }
    : undefined;
  const performance = useQuery({
    ...fctBuilderPerformanceDailyServiceListOptions({ query }),
    enabled: !!span,
    placeholderData: keepPreviousData,
  });
  const registry = useQuery({
    ...fctBuilderRegistryDailyServiceListOptions({ query }),
    enabled: !!span,
    placeholderData: keepPreviousData,
  });

  return {
    performance: performance.data?.fct_builder_performance_daily ?? [],
    registry: registry.data?.fct_builder_registry_daily ?? [],
    isLoading: performance.isLoading || registry.isLoading,
    error: (performance.error ?? registry.error) as Error | null,
  };
}
