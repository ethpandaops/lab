import { useQueries } from '@tanstack/react-query';

import { useNetwork } from '@/hooks/useNetwork';
import { listByPath } from '@/pages/ethereum/entities/api/entity-models';

/**
 * The latest of the tables' first days, as their earliest rows say: the first day every one of them has figures for.
 * One ordered read of a row per daily table; undefined until they load or when any has no rows.
 */
export function useTableFrom(tables: readonly string[]): string | undefined {
  const { currentNetwork } = useNetwork();
  const results = useQueries({
    queries: tables.map(table => ({
      queryKey: ['entities', 'table-from', currentNetwork?.name, table],
      queryFn: async ({ signal }: { signal: AbortSignal }) => {
        const response = await listByPath(table)({
          query: { day_start_date_like: '20%', order_by: 'day_start_date asc', page_size: 1 },
          signal,
        });
        const rows = (response.data as Record<string, { day_start_date?: string }[] | undefined>)[table];
        return rows?.[0]?.day_start_date ?? null;
      },
      enabled: !!currentNetwork,
      staleTime: 5 * 60 * 1000,
      retry: 2,
    })),
  });
  const firsts = results.map(result => result.data);
  if (firsts.some(first => !first)) return undefined;
  return (firsts as string[]).sort().at(-1);
}
