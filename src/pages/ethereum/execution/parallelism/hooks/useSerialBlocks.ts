import { useQuery } from '@tanstack/react-query';

import { intBlockAccessListParallelismServiceListOptions } from '@/api/@tanstack/react-query.gen';
import type { IntBlockAccessListParallelism } from '@/api/types.gen';
import { MIN_SERIAL_BLOCK_TRANSACTIONS } from '@/pages/ethereum/execution/parallelism/constants';
import { GLAMSTERDAM_RETRY } from '@/utils/glamsterdam';

const MICROS = 1_000_000;

/**
 * The 20 blocks of UTC `day` with the smallest share of conflict-free transactions, among blocks with at least
 * MIN_SERIAL_BLOCK_TRANSACTIONS transactions. Disabled without a day.
 */
export function useSerialBlocks(day: string | null): {
  blocks: IntBlockAccessListParallelism[];
  isLoading: boolean;
  error: Error | null;
} {
  const start = day ? Date.parse(`${day}T00:00:00Z`) / 1000 : 0;
  const query = useQuery({
    ...intBlockAccessListParallelismServiceListOptions({
      query: day
        ? {
            block_date_time_gte: start * MICROS,
            block_date_time_lt: (start + 86_400) * MICROS,
            transaction_count_gte: MIN_SERIAL_BLOCK_TRANSACTIONS,
            order_by: 'independent_transaction_share',
            page_size: 20,
          }
        : undefined,
    }),
    enabled: !!day,
    retry: GLAMSTERDAM_RETRY,
  });
  return {
    blocks: query.data?.int_block_access_list_parallelism ?? [],
    isLoading: query.isLoading,
    error: query.error as Error | null,
  };
}
