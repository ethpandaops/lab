import { useQuery } from '@tanstack/react-query';

import { intBlockAccessListParallelismServiceList } from '@/api/sdk.gen';
import type { IntBlockAccessListParallelism } from '@/api/types.gen';
import { useBounds } from '@/hooks/useBounds';
import { useNetwork } from '@/hooks/useNetwork';
import { SAMPLE_BLOCKS } from '@/pages/ethereum/execution/block-access-lists/constants';
import { spread } from '@/pages/ethereum/execution/block-access-lists/utils/access-lists';
import { SECONDS_PER_SLOT } from '@/utils/beacon';
import { bucketSeconds, GLAMSTERDAM_RETRY, isHourly, type BucketSpan } from '@/utils/glamsterdam';

const MICROS = 1_000_000;

/** Block numbers one request asks for, which keeps its URL short */
const REQUEST_BLOCKS = 250;

/**
 * Up to SAMPLE_BLOCKS blocks spread evenly across `span`, each with its access list's figures. The table is keyed by
 * block number: each block takes at least one slot, so the span's first block is no further below the latest one than
 * the slots since the span began. Disabled without a span or bounds.
 */
export function useBlockSample(span: BucketSpan | null): {
  blocks: IntBlockAccessListParallelism[];
  isLoading: boolean;
  error: Error | null;
} {
  const { currentNetwork } = useNetwork();
  const bounds = useBounds();
  const table = bounds.data?.int_block_access_list_parallelism;
  const query = useQuery({
    queryKey: ['block-access-lists', 'sample', currentNetwork?.name, span?.from, span?.to],
    queryFn: async ({ signal }): Promise<IntBlockAccessListParallelism[]> => {
      const start = bucketSeconds(span!.from);
      const end = bucketSeconds(span!.to) + (isHourly(span!) ? 3_600 : 86_400);
      const slotsSinceStart = Math.ceil((Date.now() / 1000 - start) / SECONDS_PER_SLOT);
      const numbers = spread(Math.max(table!.min, table!.max - slotsSinceStart), table!.max, SAMPLE_BLOCKS);
      const requests = Array.from({ length: Math.ceil(numbers.length / REQUEST_BLOCKS) }, (_, i) =>
        intBlockAccessListParallelismServiceList({
          query: {
            block_number_in_values: numbers.slice(i * REQUEST_BLOCKS, (i + 1) * REQUEST_BLOCKS).join(','),
            page_size: REQUEST_BLOCKS,
          },
          signal,
          throwOnError: true,
        })
      );
      const pages = await Promise.all(requests);
      return pages
        .flatMap(({ data }) => data.int_block_access_list_parallelism ?? [])
        .filter(({ block_date_time: time = 0 }) => time >= start * MICROS && time < end * MICROS);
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
