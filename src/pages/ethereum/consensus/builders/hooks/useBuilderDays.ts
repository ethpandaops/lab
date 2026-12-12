import { keepPreviousData, useQuery } from '@tanstack/react-query';

import {
  fctBuilderRegistryDailyServiceListOptions,
  fctBuilderRegistryHourlyServiceListOptions,
} from '@/api/@tanstack/react-query.gen';
import {
  dimBuilderServiceList,
  fctBuilderPerformanceDailyServiceList,
  fctBuilderPerformanceHourlyServiceList,
} from '@/api/sdk.gen';
import type { DimBuilder, FctBuilderRegistryDaily, FctBuilderRegistryHourly } from '@/api/types.gen';
import type { BuilderRecord } from '@/pages/ethereum/consensus/builders/utils/builders';
import { useNetwork } from '@/hooks/useNetwork';
import { fetchAllPages } from '@/utils/api-pagination';
import {
  GLAMSTERDAM_RETRY,
  hourBounds,
  isHourly,
  spanDays,
  withoutNewestHour,
  type BucketSpan,
} from '@/utils/glamsterdam';

/**
 * Every builder's record and the builder registry over `span`, one row a day or, for a span of hours, an hour, oldest
 * first, and every builder's operator from `dim_builder`. The record has a row per builder a day or hour, so it reads
 * every page. Disabled without a span; keeps the previous range on screen while the next loads, but never another
 * network's records. `builders` is empty while `dim_builder` has no rows on the network or can't be read, so the page
 * names builders by index instead of failing, and once it has failed the page stops waiting for it.
 */
export function useBuilderDays(span: BucketSpan | null): {
  performance: BuilderRecord[];
  registry: (FctBuilderRegistryDaily | FctBuilderRegistryHourly)[];
  builders: DimBuilder[];
  isLoading: boolean;
  error: Error | null;
} {
  const { currentNetwork } = useNetwork();
  const hourly = !!span && isHourly(span);
  const days = span && !hourly ? spanDays(span).join(',') : undefined;
  const hours = span && hourly ? hourBounds(span) : undefined;
  const performance = useQuery({
    queryKey: ['builders', 'performance', currentNetwork?.name, hourly ? 'hour' : 'day', days ?? hours],
    queryFn: ({ signal }): Promise<BuilderRecord[]> =>
      hours
        ? fetchAllPages<BuilderRecord>(
            fctBuilderPerformanceHourlyServiceList,
            {
              query: { ...hours, order_by: 'hour_start_date_time, is_self_build, builder_index', page_size: 10_000 },
            },
            'fct_builder_performance_hourly',
            signal
          )
        : fetchAllPages<BuilderRecord>(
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
      previousQuery?.queryKey[2] === currentNetwork?.name && previousQuery?.queryKey[3] === (hourly ? 'hour' : 'day')
        ? previous
        : undefined,
    retry: GLAMSTERDAM_RETRY,
  });
  const registryByDay = useQuery({
    ...fctBuilderRegistryDailyServiceListOptions({
      query: days ? { day_start_date_in_values: days, order_by: 'day_start_date', page_size: 10_000 } : undefined,
    }),
    enabled: !!days,
    placeholderData: keepPreviousData,
    retry: GLAMSTERDAM_RETRY,
  });
  const registryByHour = useQuery({
    ...fctBuilderRegistryHourlyServiceListOptions({
      query: hours ? { ...hours, order_by: 'hour_start_date_time', page_size: 10_000 } : undefined,
    }),
    enabled: !!hours,
    placeholderData: keepPreviousData,
    retry: GLAMSTERDAM_RETRY,
  });
  const registry = hourly ? registryByHour : registryByDay;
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
    performance: hourly ? withoutNewestHour(performance.data ?? []) : (performance.data ?? []),
    registry: hourly
      ? withoutNewestHour(registryByHour.data?.fct_builder_registry_hourly ?? [])
      : (registryByDay.data?.fct_builder_registry_daily ?? []),
    builders: builders.data ?? [],
    isLoading: performance.isLoading || registry.isLoading || (builders.isLoading && !builders.errorUpdateCount),
    error: (performance.error ?? registry.error) as Error | null,
  };
}
