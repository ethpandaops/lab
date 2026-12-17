import { useQueries } from '@tanstack/react-query';

import { useNetwork } from '@/hooks/useNetwork';
import { client } from '@/api/client.gen';

/**
 * Each per-entity daily table's per-group twin, which keeps its whole history and so shows where that history starts.
 * Read by path: the twins leave cbt-api once the re-keyed tables are whole, and the "All" notes then stay hidden.
 */
const GROUP_TWINS: Readonly<Record<string, string>> = {
  fct_validator_stake_by_entity_daily: 'fct_validator_stake_by_entity_group_daily',
  fct_validator_stake_by_label_daily: 'fct_validator_stake_by_entity_group_daily',
  fct_attestation_vote_correctness_by_entity_daily: 'fct_attestation_vote_correctness_by_entity_group_daily',
  fct_block_proposal_by_entity_daily: 'fct_block_proposal_by_entity_group_daily',
  fct_block_graffiti_client_by_entity_daily: 'fct_block_graffiti_client_by_entity_group_daily',
  fct_block_graffiti_client_version_by_entity_daily: 'fct_block_graffiti_client_version_by_entity_group_daily',
};

/** The per-group twins of `tables`, for tables that have one */
export const groupTwins = (tables: readonly string[]): string[] =>
  tables.flatMap(table => (GROUP_TWINS[table] ? [GROUP_TWINS[table]] : []));

export interface UseTableFromResult {
  /** The latest of the tables' first days: the first day every one of them has figures for */
  from?: string;
  /** Every earliest-row read has answered or failed */
  settled: boolean;
}

/**
 * Where daily tables start, from one ordered read of their earliest row each. `from` is undefined until they load, or
 * when any has no rows.
 */
export function useTableFrom(tables: readonly string[], enabled = true): UseTableFromResult {
  const { currentNetwork } = useNetwork();
  const results = useQueries({
    queries: tables.map(table => ({
      queryKey: ['entities', 'table-from', currentNetwork?.name, table],
      queryFn: async ({ signal }: { signal: AbortSignal }) => {
        const response = await client.get({
          url: `/api/v1/${table}`,
          query: { day_start_date_like: '20%', order_by: 'day_start_date asc', page_size: 1 },
          signal,
          throwOnError: true,
        });
        const rows = (response.data as Record<string, { day_start_date?: string }[] | undefined>)[table];
        return rows?.[0]?.day_start_date ?? null;
      },
      enabled: enabled && !!currentNetwork,
      staleTime: 5 * 60 * 1000,
      retry: 2,
    })),
  });
  const firsts = results.map(result => result.data);
  return {
    from: firsts.some(first => !first) ? undefined : (firsts as string[]).sort().at(-1),
    settled: results.every(result => !result.isPending || result.fetchStatus === 'idle'),
  };
}
