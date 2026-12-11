import { useQuery } from '@tanstack/react-query';

import { intBlockAccessListParallelismServiceListOptions } from '@/api/@tanstack/react-query.gen';
import type { IntBlockAccessListParallelism } from '@/api/types.gen';
import { useBounds } from '@/hooks/useBounds';
import { MIN_SERIAL_BLOCK_TRANSACTIONS } from '@/pages/ethereum/execution/parallelism/constants';
import { GLAMSTERDAM_RETRY } from '@/utils/glamsterdam';

const MICROS = 1_000_000;
const SLOT_SECONDS = 12;

/**
 * The 20 blocks of UTC `day` with the smallest share of write-independent transactions, among blocks with at least
 * MIN_SERIAL_BLOCK_TRANSACTIONS transactions. The API needs a block number filter, and the table's bounds are block
 * numbers: each block takes at least one slot, so no block of the day is further below the latest one than the slots
 * since the day began. Disabled without a day or bounds.
 */
export function useSerialBlocks(
  day: string | null,
  nowMs: number
): { blocks: IntBlockAccessListParallelism[]; isLoading: boolean; error: Error | null } {
  const bounds = useBounds();
  const table = bounds.data?.int_block_access_list_parallelism;
  const start = day ? Date.parse(`${day}T00:00:00Z`) / 1000 : 0;
  const slotsSinceStart = Math.ceil((nowMs / 1000 - start) / SLOT_SECONDS);
  const query = useQuery({
    ...intBlockAccessListParallelismServiceListOptions({
      query:
        day && table
          ? {
              block_number_gte: Math.max(table.min, table.max - slotsSinceStart),
              block_date_time_gte: start * MICROS,
              block_date_time_lt: (start + 86_400) * MICROS,
              transaction_count_gte: MIN_SERIAL_BLOCK_TRANSACTIONS,
              order_by: 'independent_transaction_share',
              page_size: 20,
            }
          : undefined,
    }),
    enabled: !!day && !!table,
    retry: GLAMSTERDAM_RETRY,
  });
  return {
    blocks: query.data?.int_block_access_list_parallelism ?? [],
    isLoading: query.isLoading,
    error: query.error as Error | null,
  };
}
