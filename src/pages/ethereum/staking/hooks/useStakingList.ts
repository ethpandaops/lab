import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { useNetwork } from '@/hooks/useNetwork';
import { QUERY_RETRIES } from '@/pages/ethereum/staking/constants';
import { fetchAllPages } from '@/utils/api-pagination';
import { currentUtcDate } from '@/utils/time';

type ListFn = Parameters<typeof fetchAllPages>[0];

/**
 * Every row of one cbt-api table matching the query, all pages read. The key holds the network and today's UTC date,
 * so a new network or a new day never reuses old rows. With `keepPrevious`, a new query keeps showing the previous
 * one's rows from the same network while it loads.
 */
export function useStakingList<T>(
  table: string,
  list: ListFn,
  query: Record<string, unknown>,
  nowMs: number,
  enabled: boolean,
  keepPrevious = false
): UseQueryResult<T[], Error> {
  const network = useNetwork().currentNetwork?.name;
  return useQuery({
    queryKey: ['staking', table, network, currentUtcDate(nowMs), query],
    queryFn: ({ signal }) => fetchAllPages<T>(list, { query: { ...query, page_size: 10_000 } }, table, signal),
    enabled: enabled && !!network,
    retry: QUERY_RETRIES,
    placeholderData: (previous, previousQuery) =>
      keepPrevious && previousQuery?.queryKey[2] === network ? previous : undefined,
  });
}
