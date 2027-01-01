import { useMemo } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { fctExecutionRequestQueueByBlockServiceListOptions } from '@/api/@tanstack/react-query.gen';
import {
  fctExecutionRequestQueueByBlockServiceList,
  fctExecutionRequestQueueDailyServiceList,
  fctExecutionRequestQueueHourlyServiceList,
} from '@/api/sdk.gen';
import type {
  FctExecutionRequestQueueByBlock,
  FctExecutionRequestQueueDaily,
  FctExecutionRequestQueueHourly,
} from '@/api/types.gen';
import { useTableBounds } from '@/hooks/useBounds';
import {
  CONTRACTS,
  feeLine,
  perContract,
  type FeeBlock,
  type FeeBucket,
  type FeeLine,
  type PerContract,
  type RequestQueue,
} from '@/pages/ethereum/validators/utils/request-fees';
import { fetchAllPages } from '@/utils/api-pagination';

const NOW_REFRESH_MS = 12_000;
/** The by-block table is written every 30 seconds, the hourly and daily ones every 5 minutes */
const LINE_REFRESH_MS = 30_000;
const BUCKETS_REFRESH_MS = 300_000;
const BLOCKS_PER_DAY = 7200;
/** Queries start at a round block, so their key doesn't change with every block */
const roundBlock = (block: number): number => Math.max(0, Math.floor(block / 1000) * 1000);

const BOTH = { contract_in_values: CONTRACTS.join(',') };

export type RequestQueues = PerContract<RequestQueue & FeeBlock>;

const toBlock = (row: FctExecutionRequestQueueByBlock): FeeBlock => ({
  block: row.block_number ?? 0,
  time: row.block_date_time ?? 0,
  excess: row.excess ?? 0,
});

/**
 * What the exit and consolidation request contracts hold right now, refreshed about every block. `isAvailable` is false
 * on a network that doesn't collect it. The last answer stays while a refresh fails, so show how old it is.
 */
export function useRequestFees(): { queues: RequestQueues | undefined; isAvailable: boolean; hasFailed: boolean } {
  // The queue table has no bounds of its own; it is built from this one
  const counts = useTableBounds('int_execution_request_by_block');
  const query = useQuery({
    ...fctExecutionRequestQueueByBlockServiceListOptions({
      query: {
        ...BOTH,
        block_number_gte: roundBlock((counts.data?.max ?? 0) - 1000),
        order_by: 'block_number desc',
        page_size: 100,
      },
    }),
    enabled: !!counts.data,
    refetchInterval: NOW_REFRESH_MS,
    placeholderData: keepPreviousData,
    select: (data): RequestQueues | null => {
      const rows = data.fct_execution_request_queue_by_block ?? [];
      // A block above the newest one can be left over from an earlier run, when it has since been reorged out
      const lastRun = Math.max(...rows.map(row => row.updated_date_time ?? 0));
      const newest = perContract(contract =>
        rows.find(row => row.contract === contract && row.updated_date_time === lastRun)
      );
      if (!newest.withdrawal || !newest.consolidation) return null;
      return perContract(contract => ({
        ...toBlock(newest[contract]!),
        waiting: newest[contract]!.queue_length ?? 0,
      }));
    },
  });

  return {
    queues: query.data ?? undefined,
    isAvailable: !!counts.data,
    // Without recent rows on a network that counts the requests, the table has stopped
    hasFailed: query.data === null || (!query.data && query.failureCount > 0),
  };
}

/** Each contract's fee block by block over the last `days`, up to the block in `queues` */
export function useRequestFeeLines(
  days: number,
  queues: RequestQueues | undefined,
  enabled: boolean
): { lines: PerContract<FeeLine> | undefined; hasFailed: boolean } {
  const counts = useTableBounds('int_execution_request_by_block');
  const first = roundBlock((counts.data?.max ?? 0) - days * BLOCKS_PER_DAY);
  const query = useQuery({
    queryKey: ['request-fees', 'by-block', days, first],
    queryFn: async ({ signal }) => {
      const read = (query: Record<string, unknown>): Promise<FctExecutionRequestQueueByBlock[]> =>
        fetchAllPages<FctExecutionRequestQueueByBlock>(
          fctExecutionRequestQueueByBlockServiceList,
          { query: { ...BOTH, ...query, page_size: 10_000 } },
          'fct_execution_request_queue_by_block',
          signal
        );
      const [start, requests] = await Promise.all([
        read({ block_number_eq: first }),
        read({ block_number_gt: first, request_count_gt: 0, order_by: 'block_number' }),
      ]);
      return [...start, ...requests];
    },
    enabled: enabled && !!counts.data && !!queues,
    refetchInterval: LINE_REFRESH_MS,
    placeholderData: (previous, previousQuery) => (previousQuery?.queryKey[2] === days ? previous : undefined),
  });

  const rows = query.data;
  const lines = useMemo(
    () =>
      rows &&
      queues &&
      perContract(contract =>
        feeLine(contract, [
          ...rows.filter(r => r.contract === contract && (r.block_number ?? 0) < queues[contract].block).map(toBlock),
          queues[contract],
        ])
      ),
    [rows, queues]
  );
  return { lines, hasFailed: !rows && query.failureCount > 0 };
}

/**
 * Each contract's highest fee per hour or UTC day since `from`, oldest first. All days for a null `from`. Every run writes
 * the whole table, so its history goes up to `updatedAt`, in unix seconds.
 */
export function useRequestFeeBuckets(
  grain: 'hour' | 'day',
  from: number | null,
  enabled: boolean
): { buckets: FeeBucket[] | undefined; updatedAt: number | undefined; hasFailed: boolean } {
  const query = useQuery({
    queryKey: ['request-fees', grain, grain === 'hour' ? from : null],
    queryFn: async ({ signal }): Promise<{ buckets: FeeBucket[]; updatedAt: number }> => {
      const rows =
        grain === 'hour'
          ? (
              await fetchAllPages<FctExecutionRequestQueueHourly>(
                fctExecutionRequestQueueHourlyServiceList,
                { query: { ...BOTH, hour_start_date_time_gte: from ?? 0, page_size: 10_000 } },
                'fct_execution_request_queue_hourly',
                signal
              )
            ).map(row => ({ ...row, start: row.hour_start_date_time ?? 0 }))
          : (
              await fetchAllPages<FctExecutionRequestQueueDaily>(
                fctExecutionRequestQueueDailyServiceList,
                { query: { ...BOTH, page_size: 10_000 } },
                'fct_execution_request_queue_daily',
                signal
              )
            ).map(row => ({ ...row, start: Date.parse(`${row.day_start_date}T00:00:00Z`) / 1000 }));
      const byStart = new Map<number, FeeBucket>();
      for (const row of rows) {
        const bucket = byStart.get(row.start) ?? {
          from: row.start,
          to: row.start + (grain === 'hour' ? 3600 : 86_400),
          excess: perContract(() => 0),
          expensive: perContract(() => 0),
          highestAt: row.start,
        };
        const contract = CONTRACTS.find(name => name === row.contract);
        if (!contract) continue;
        bucket.excess[contract] = row.max_excess ?? 0;
        bucket.expensive[contract] = row.expensive_seconds ?? 0;
        byStart.set(row.start, bucket);
      }
      return {
        buckets: [...byStart.values()].sort((a, b) => a.from - b.from),
        updatedAt: rows.reduce((latest, row) => Math.max(latest, row.updated_date_time ?? 0), 0),
      };
    },
    enabled,
    refetchInterval: BUCKETS_REFRESH_MS,
  });

  return {
    buckets: query.data?.buckets.filter(bucket => from === null || bucket.from >= from),
    updatedAt: query.data?.updatedAt,
    hasFailed: !query.data && query.failureCount > 0,
  };
}
