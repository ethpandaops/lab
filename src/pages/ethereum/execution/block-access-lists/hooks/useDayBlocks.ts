import { useQuery } from '@tanstack/react-query';

import { intBlockAccessListParallelismServiceList } from '@/api/sdk.gen';
import type { IntBlockAccessListParallelism } from '@/api/types.gen';
import { useBounds } from '@/hooks/useBounds';
import { useNetwork } from '@/hooks/useNetwork';
import { MIN_OVERLAP_TRANSACTIONS, type BlockOrder } from '@/pages/ethereum/execution/block-access-lists/constants';
import { SECONDS_PER_SLOT } from '@/utils/beacon';
import { GLAMSTERDAM_RETRY } from '@/utils/glamsterdam';

const MICROS = 1_000_000;

/** How often the day's blocks are read again, as the latest day keeps filling */
const REFRESH_MS = 60_000;

/**
 * The 20 blocks of UTC `day` that lead `order`: the most transactions overlapping an earlier one, the largest access
 * list, or the lowest speedup ceiling among blocks that used at least half of `gasLimit`. The API needs a block number
 * filter: each block takes at least one slot, so no block of the day is further below the latest one than the slots
 * since the day began. Disabled without a day or bounds, and by ceiling without a gas limit.
 */
export function useDayBlocks(
  day: string | null,
  order: BlockOrder,
  gasLimit: number | null
): { blocks: IntBlockAccessListParallelism[]; isLoading: boolean; error: Error | null } {
  const { currentNetwork } = useNetwork();
  const bounds = useBounds();
  const table = bounds.data?.int_block_access_list_parallelism;
  const query = useQuery({
    queryKey: ['block-access-lists', 'day', currentNetwork?.name, day, order],
    queryFn: async ({ signal }): Promise<IntBlockAccessListParallelism[]> => {
      const start = Date.parse(`${day}T00:00:00Z`) / 1000;
      const slotsSinceStart = Math.ceil((Date.now() / 1000 - start) / SECONDS_PER_SLOT);
      const ordering = {
        overlap: { order_by: 'independent_transaction_share', transaction_count_gte: MIN_OVERLAP_TRANSACTIONS },
        size: { order_by: 'bal_items desc' },
        ceiling: { order_by: 'critical_path_share desc', gas_used_gte: Math.floor((gasLimit ?? 0) / 2) },
      }[order];
      const { data } = await intBlockAccessListParallelismServiceList({
        query: {
          block_number_gte: Math.max(table!.min, table!.max - slotsSinceStart),
          block_date_time_gte: start * MICROS,
          block_date_time_lt: (start + 86_400) * MICROS,
          ...ordering,
          page_size: 20,
        },
        signal,
        throwOnError: true,
      });
      return data.int_block_access_list_parallelism ?? [];
    },
    enabled: !!day && !!table && (order !== 'ceiling' || !!gasLimit),
    refetchInterval: REFRESH_MS,
    retry: GLAMSTERDAM_RETRY,
  });
  return { blocks: query.data ?? [], isLoading: query.isLoading, error: query.error as Error | null };
}
