import { useQuery } from '@tanstack/react-query';

import { intBlockAccessListParallelismServiceList } from '@/api/sdk.gen';
import type {
  IntBlockAccessListParallelism as Block,
  IntBlockAccessListParallelismServiceListData,
} from '@/api/types.gen';
import { useBounds } from '@/hooks/useBounds';
import { useNetwork } from '@/hooks/useNetwork';
import { SAMPLE_BLOCKS } from '@/pages/ethereum/execution/block-access-lists/constants';
import { atInterval } from '@/pages/ethereum/execution/block-access-lists/utils/access-lists';
import { SECONDS_PER_SLOT } from '@/utils/beacon';
import { bucketSeconds, GLAMSTERDAM_RETRY, isHourly, type BucketSpan } from '@/utils/glamsterdam';

const MICROS = 1_000_000;

/** Block numbers one request asks for, which keeps its URL short */
const REQUEST_BLOCKS = 250;

/**
 * At least SAMPLE_BLOCKS blocks, where the span has them, at one fixed interval, each with its access list's figures.
 * The interval runs between the first and last blocks the table has in the span, so a network whose data stops early
 * still gets a whole sample, and the same data always gives the same blocks. The table is keyed by block number: each
 * block takes at least one slot, so the span's first block is no further below the latest one than the slots since the
 * span began. Disabled without a span or bounds.
 */
export function useBlockSample(span: BucketSpan | null): {
  blocks: Block[];
  isLoading: boolean;
  error: Error | null;
} {
  const { currentNetwork } = useNetwork();
  const bounds = useBounds();
  const table = bounds.data?.int_block_access_list_parallelism;
  const query = useQuery({
    queryKey: ['block-access-lists', 'sample', currentNetwork?.name, span?.from, span?.to],
    queryFn: async ({ signal }): Promise<Block[]> => {
      const start = bucketSeconds(span!.from);
      const end = bucketSeconds(span!.to) + (isHourly(span!) ? 3_600 : 86_400);
      const slotsSinceStart = Math.ceil((Date.now() / 1000 - start) / SECONDS_PER_SLOT);
      const blocks = (query: IntBlockAccessListParallelismServiceListData['query']): Promise<Block[]> =>
        intBlockAccessListParallelismServiceList({ query, signal, throwOnError: true }).then(
          ({ data }) => data.int_block_access_list_parallelism ?? []
        );
      const inSpan = {
        block_number_gte: Math.max(table!.min, table!.max - slotsSinceStart),
        block_date_time_gte: start * MICROS,
        block_date_time_lt: end * MICROS,
        page_size: 1,
      };
      const [[first], [last]] = await Promise.all([
        blocks({ ...inSpan, order_by: 'block_number' }),
        blocks({ ...inSpan, order_by: 'block_number desc' }),
      ]);
      if (first?.block_number === undefined || last?.block_number === undefined) return [];
      const numbers = atInterval(first.block_number, last.block_number, SAMPLE_BLOCKS);
      const pages = await Promise.all(
        Array.from({ length: Math.ceil(numbers.length / REQUEST_BLOCKS) }, (_, i) =>
          blocks({
            block_number_in_values: numbers.slice(i * REQUEST_BLOCKS, (i + 1) * REQUEST_BLOCKS).join(','),
            page_size: REQUEST_BLOCKS,
          })
        )
      );
      return pages.flat();
    },
    enabled: !!span && !!table,
    staleTime: Infinity,
    // Keeps the last range on screen while the next loads, but never another network's blocks
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[2] === currentNetwork?.name ? previous : undefined,
    retry: GLAMSTERDAM_RETRY,
  });
  return { blocks: query.data ?? [], isLoading: query.isLoading, error: query.error as Error | null };
}
