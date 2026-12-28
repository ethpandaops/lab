import { useMemo } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  fctBlockGraffitiClientByEntityDailyServiceList,
  fctBlockGraffitiClientByEntityHourlyServiceList,
  fctBlockGraffitiClientDailyServiceList,
  fctBlockGraffitiClientHourlyServiceList,
} from '@/api/sdk.gen';
import type {
  FctBlockGraffitiClientByEntityDaily,
  FctBlockGraffitiClientByEntityHourly,
  FctBlockGraffitiClientDaily,
  FctBlockGraffitiClientHourly,
} from '@/api/types.gen';
import { useNetwork } from '@/hooks/useNetwork';
import { fetchAllPages } from '@/utils/api-pagination';
import { completeBucketEnd, completeUtcDays, currentUtcDate, hasCompleteDaySince } from '@/utils/time';
import { fillTimeKeys } from '@/pages/ethereum/execution/overview/overview.utils';
import { PAGE_SIZE, TIME_RANGE_CONFIG, type TimePeriod } from '@/pages/ethereum/clients/constants';
import { entityQuery, toClientCountRecords, type ClientCountRecord } from '@/pages/ethereum/clients/utils/client-share';
import { chunksFor } from './useVersionCounts';

export interface UseClientCountsResult {
  /** Aggregate rows for the selected window */
  records: ClientCountRecord[];
  /** Every time bucket in the window, gaps included */
  keys: string[];
  /** Whether the window uses daily buckets */
  isDaily: boolean;
  isLoading: boolean;
  error: Error | null;
}

/**
 * Block counts per client pair for the period: hourly table for short windows, daily for long ones.
 * With an entity, counts come from the per-entity tables and cover only its blocks.
 */
export function useClientCounts(timePeriod: TimePeriod, entity?: string): UseClientCountsResult {
  const { currentNetwork } = useNetwork();
  // A network without a complete day has nothing in the daily tables, and 7 days of hours hold all of it
  const hasDays = hasCompleteDaySince(currentNetwork?.genesis_time);
  const config = TIME_RANGE_CONFIG[hasDays || timePeriod === '24h' ? timePeriod : '7d'];
  const isDaily = config.dataType === 'daily';

  const hourlyEnd = useMemo(() => completeBucketEnd('hour'), []);
  const today = useMemo(() => currentUtcDate(), []);
  const hourlyStart = hourlyEnd - (config.days ?? 0) * 24 * 3600;

  const query = useQuery({
    queryKey: [
      'graffiti-clients',
      'counts',
      currentNetwork?.name,
      timePeriod,
      isDaily ? today : hourlyStart,
      entity ?? '',
    ],
    queryFn: async ({ signal }): Promise<ClientCountRecord[]> => {
      if (!isDaily) {
        const query = {
          hour_start_date_time_gte: hourlyStart,
          hour_start_date_time_lt: hourlyEnd,
          order_by: 'hour_start_date_time asc',
          page_size: PAGE_SIZE,
        };
        const rows = entity
          ? await fetchAllPages<FctBlockGraffitiClientByEntityHourly>(
              fctBlockGraffitiClientByEntityHourlyServiceList,
              { query: { ...query, ...entityQuery(entity) } },
              'fct_block_graffiti_client_by_entity_hourly',
              signal
            )
          : await fetchAllPages<FctBlockGraffitiClientHourly>(
              fctBlockGraffitiClientHourlyServiceList,
              { query },
              'fct_block_graffiti_client_hourly',
              signal
            );
        return toClientCountRecords(rows, false);
      }

      // The daily tables only filter their date key by value, so bounded windows list their dates and all history
      // loads a query per calendar year, in parallel.
      const dateFilters =
        config.days === null
          ? chunksFor('daily', undefined, completeBucketEnd('day')).map(chunk => chunk.query)
          : [{ day_start_date_in_values: completeUtcDays(config.days).join(',') }];

      const chunks = await Promise.all(
        dateFilters.map(dateFilter => {
          const query = { ...dateFilter, order_by: 'day_start_date asc', page_size: PAGE_SIZE };
          return entity
            ? fetchAllPages<FctBlockGraffitiClientByEntityDaily>(
                fctBlockGraffitiClientByEntityDailyServiceList,
                { query: { ...query, ...entityQuery(entity) } },
                'fct_block_graffiti_client_by_entity_daily',
                signal
              )
            : fetchAllPages<FctBlockGraffitiClientDaily>(
                fctBlockGraffitiClientDailyServiceList,
                { query },
                'fct_block_graffiti_client_daily',
                signal
              );
        })
      );
      return toClientCountRecords(chunks.flat(), true);
    },
    enabled: !!currentNetwork,
    placeholderData: keepPreviousData,
  });

  const records = useMemo(() => query.data ?? [], [query.data]);
  // While another window loads, the previous window's records stay, keyed by their own bucket: days have dashes
  const firstRecord = records[0];
  const recordsDaily = query.isPlaceholderData && firstRecord ? firstRecord.key.includes('-') : isDaily;

  const keys = useMemo(() => {
    const unique = [...new Set(records.map(record => record.key))].sort();
    return fillTimeKeys(unique, recordsDaily);
  }, [records, recordsDaily]);

  return { records, keys, isDaily: recordsDaily, isLoading: query.isLoading, error: query.error };
}
