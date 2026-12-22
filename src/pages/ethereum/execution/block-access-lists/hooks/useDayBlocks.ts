import { useQuery } from '@tanstack/react-query';

import { intBlockAccessListParallelismServiceListOptions } from '@/api/@tanstack/react-query.gen';
import type { IntBlockAccessListParallelism } from '@/api/types.gen';
import { useBounds } from '@/hooks/useBounds';
import { MIN_OVERLAP_TRANSACTIONS, type BlockOrder } from '@/pages/ethereum/execution/block-access-lists/constants';
import { SECONDS_PER_SLOT } from '@/utils/beacon';
import { GLAMSTERDAM_RETRY } from '@/utils/glamsterdam';

const MICROS = 1_000_000;

/** Half the gas limit the networks run at or near, in gas, below which a block's ceiling says it is light */
const HALF_FULL = (gasLimit: number): number => Math.floor(gasLimit / 2);

/**
 * The 20 blocks of UTC `day` that lead `order`: the most transactions overlapping an earlier one, the largest access
 * list, or the lowest speedup ceiling among blocks at least half full. The API needs a block number filter, and the
 * table's bounds are block numbers: each block takes at least one slot, so no block of the day is further below the
 * latest one than the slots since the day began. Disabled without a day or bounds, and by ceiling without a gas limit.
 */
export function useDayBlocks(
  day: string | null,
  order: BlockOrder,
  gasLimit: number | null,
  nowMs: number
): { blocks: IntBlockAccessListParallelism[]; isLoading: boolean; error: Error | null } {
  const bounds = useBounds();
  const table = bounds.data?.int_block_access_list_parallelism;
  const start = day ? Date.parse(`${day}T00:00:00Z`) / 1000 : 0;
  const slotsSinceStart = Math.ceil((nowMs / 1000 - start) / SECONDS_PER_SLOT);
  const ordering = {
    overlap: { order_by: 'independent_transaction_share', transaction_count_gte: MIN_OVERLAP_TRANSACTIONS },
    size: { order_by: 'bal_items desc' },
    ceiling: { order_by: 'critical_path_share desc', gas_used_gte: HALF_FULL(gasLimit ?? 0) },
  }[order];
  const enabled = !!day && !!table && (order !== 'ceiling' || !!gasLimit);
  const query = useQuery({
    ...intBlockAccessListParallelismServiceListOptions({
      query:
        day && table
          ? {
              block_number_gte: Math.max(table.min, table.max - slotsSinceStart),
              block_date_time_gte: start * MICROS,
              block_date_time_lt: (start + 86_400) * MICROS,
              ...ordering,
              page_size: 20,
            }
          : undefined,
    }),
    enabled,
    retry: GLAMSTERDAM_RETRY,
  });
  return {
    blocks: query.data?.int_block_access_list_parallelism ?? [],
    isLoading: query.isLoading,
    error: query.error as Error | null,
  };
}
