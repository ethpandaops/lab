import { useQuery } from '@tanstack/react-query';

import { fctExecutionRequestQueueHeadServiceListOptions } from '@/api/@tanstack/react-query.gen';
import { useTableBounds } from '@/hooks/useBounds';
import {
  REQUEST_CONTRACTS,
  type RequestContract,
  type RequestQueue,
} from '@/pages/ethereum/validators/utils/request-fees';

const REFRESH_MS = 12_000;
const CONTRACTS = Object.keys(REQUEST_CONTRACTS) as RequestContract[];

export type RequestQueues = Record<RequestContract, RequestQueue>;

/**
 * What the exit and consolidation request contracts hold right now, refreshed about every block. `isAvailable` is false
 * on a network that doesn't collect it. The last answer stays while a refresh fails, so show how old it is.
 */
export function useRequestFees(): { queues: RequestQueues | undefined; isAvailable: boolean; hasFailed: boolean } {
  // The queue table has no bounds of its own; it is built from this one
  const counts = useTableBounds('int_execution_request_by_block');
  const query = useQuery({
    ...fctExecutionRequestQueueHeadServiceListOptions({ query: { contract_in_values: CONTRACTS.join(',') } }),
    enabled: !!counts.data,
    refetchInterval: REFRESH_MS,
    select: (data): RequestQueues | null => {
      const rows = CONTRACTS.map(contract => {
        const row = data.fct_execution_request_queue_head?.find(r => r.contract === contract);
        if (row?.excess === undefined || row.queue_length === undefined || !row.block_date_time) return undefined;
        return [contract, { excess: row.excess, waiting: row.queue_length, time: row.block_date_time }] as const;
      });
      return rows.every(row => row !== undefined) ? (Object.fromEntries(rows) as RequestQueues) : null;
    },
  });

  return {
    queues: query.data ?? undefined,
    isAvailable: !!counts.data && query.data !== null,
    hasFailed: !query.data && query.failureCount > 0,
  };
}
