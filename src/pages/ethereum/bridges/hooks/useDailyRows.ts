import { useQuery } from '@tanstack/react-query';

import { useNetwork } from '@/hooks/useNetwork';
import { fetchAllPages } from '@/utils/api-pagination';
import { samePlaceholder } from '@/pages/ethereum/bridges/utils/queries';

type ListFn = Parameters<typeof fetchAllPages>[0];

/** Days per request: the API caps the values an `_in_values` filter takes */
const DAYS_PER_REQUEST = 50;

/**
 * Every row of a daily bridge table for `days` that matches `filters`, oldest day first, read in requests of 50 days.
 * Keeps the previous days on screen while the next load, such as after the day rolls over. Disabled while `enabled`
 * is false, such as before the bounds list the table.
 */
export function useDailyRows<T extends { day_start_date?: string }>(
  list: ListFn,
  table: string,
  days: string[],
  filters: Record<string, unknown>,
  enabled: boolean
): { rows: T[]; isLoading: boolean; error: Error | null } {
  const { currentNetwork } = useNetwork();
  const query = useQuery({
    queryKey: ['bridges', table, currentNetwork?.name, days[0], days.length, filters],
    queryFn: async ({ signal }) => {
      const chunks: string[][] = [];
      for (let i = 0; i < days.length; i += DAYS_PER_REQUEST) chunks.push(days.slice(i, i + DAYS_PER_REQUEST));
      const pages = await Promise.all(
        chunks.map(chunk =>
          fetchAllPages<T>(
            list,
            {
              query: {
                ...filters,
                day_start_date_in_values: chunk.join(','),
                order_by: 'day_start_date',
                page_size: 10_000,
              },
            },
            table,
            signal
          )
        )
      );
      return pages.flat().sort((a, b) => (a.day_start_date ?? '').localeCompare(b.day_start_date ?? ''));
    },
    enabled: enabled && !!currentNetwork && days.length > 0,
    placeholderData: samePlaceholder(currentNetwork?.name),
    retry: 2,
  });
  return { rows: query.data ?? [], isLoading: query.isLoading, error: query.error };
}
