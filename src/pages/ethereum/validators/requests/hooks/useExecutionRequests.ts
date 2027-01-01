import { keepPreviousData, useQuery } from '@tanstack/react-query';

import {
  fctExecutionRequestOutcomeDailyServiceList,
  fctExecutionRequestOutcomeHourlyServiceList,
  fctExecutionRequestOutcomeServiceList,
  fctExecutionRequestRejectedTransactionServiceList,
} from '@/api/sdk.gen';
import type {
  FctExecutionRequestOutcome,
  FctExecutionRequestOutcomeDaily,
  FctExecutionRequestOutcomeHourly,
  FctExecutionRequestRejectedTransaction,
} from '@/api/types.gen';
import { useNetwork } from '@/hooks/useNetwork';
import { fetchAllPages } from '@/utils/api-pagination';
import { GLAMSTERDAM_RETRY } from '@/utils/glamsterdam';
import type { OutcomeCount } from '@/pages/ethereum/validators/utils/execution-requests';

/** The tables grow every 15 minutes to an hour */
const REFRESH_MS = 300_000;
/** The outcome of an exit, withdrawal or consolidation is decided within two epochs of its block */
const OUTCOME_SECONDS = 2 * 384;
/** The same array on every render, so what is worked out from it stays too */
const NO_ROWS: never[] = [];
const GRAIN_SECONDS = { hour: 3600, day: 86_400 } as const;

/**
 * Execution layer requests over consecutive hours or UTC days that start at `starts`, oldest first: every type's
 * outcome counts, and the rejected requests and their transactions for the sender table, each read across all pages. The
 * daily table is small, so it is read whole and the caller keeps the days it shows. Both count a request when its
 * outcome was decided, which for a deposit is when it left the queue. A network without execution layer data has no
 * transactions, so those failing to load is no error.
 */
export function useExecutionRequests(
  grain: 'hour' | 'day',
  starts: number[]
): {
  counts: OutcomeCount[];
  rejected: FctExecutionRequestOutcome[];
  transactions: FctExecutionRequestRejectedTransaction[];
  isLoading: boolean;
  isLoadingRejected: boolean;
  error: Error | null;
  rejectedError: Error | null;
} {
  const { currentNetwork } = useNetwork();
  const from = starts[0] ?? 0;
  const to = starts.length ? starts.at(-1)! + GRAIN_SECONDS[grain] : 0;
  const enabled = !!currentNetwork && starts.length > 0;
  const hourly = useQuery({
    queryKey: ['execution-requests', 'hourly', currentNetwork?.name, from],
    queryFn: ({ signal }) =>
      fetchAllPages<FctExecutionRequestOutcomeHourly>(
        fctExecutionRequestOutcomeHourlyServiceList,
        {
          query: {
            hour_start_date_time_gte: from,
            order_by: 'hour_start_date_time, request_type, status, rejection_reason',
            page_size: 10_000,
          },
        },
        'fct_execution_request_outcome_hourly',
        signal
      ),
    enabled: enabled && grain === 'hour',
    // The first hour moves on every hour
    placeholderData: keepPreviousData,
    retry: GLAMSTERDAM_RETRY,
    refetchInterval: REFRESH_MS,
    select: (rows): OutcomeCount[] => rows.map(row => ({ ...row, start: row.hour_start_date_time ?? 0 })),
  });
  const daily = useQuery({
    queryKey: ['execution-requests', 'daily', currentNetwork?.name],
    queryFn: ({ signal }) =>
      fetchAllPages<FctExecutionRequestOutcomeDaily>(
        fctExecutionRequestOutcomeDailyServiceList,
        {
          query: {
            // Every day: the API only takes queries with a condition on the key
            day_start_date_ne: '1970-01-01',
            order_by: 'day_start_date, request_type, status, rejection_reason',
            page_size: 10_000,
          },
        },
        'fct_execution_request_outcome_daily',
        signal
      ),
    enabled: enabled && grain === 'day',
    retry: GLAMSTERDAM_RETRY,
    refetchInterval: REFRESH_MS,
    select: (rows): OutcomeCount[] =>
      rows.map(row => ({ ...row, start: Date.parse(`${row.day_start_date}T00:00:00Z`) / 1000 })),
  });
  const rejected = useQuery({
    queryKey: ['execution-requests', 'rejected', currentNetwork?.name, from, to],
    queryFn: ({ signal }) =>
      fetchAllPages<FctExecutionRequestOutcome>(
        fctExecutionRequestOutcomeServiceList,
        {
          query: {
            slot_start_date_time_lt: to,
            outcome_epoch_start_date_time_gte: from,
            outcome_epoch_start_date_time_lt: to,
            status_eq: 'rejected',
            order_by: 'slot_start_date_time, request_type, position_in_block',
            page_size: 10_000,
          },
        },
        'fct_execution_request_outcome',
        signal
      ),
    enabled,
    retry: GLAMSTERDAM_RETRY,
    refetchInterval: REFRESH_MS,
  });

  const transactions = useQuery({
    queryKey: ['execution-requests', 'rejected-transactions', currentNetwork?.name, from, to],
    queryFn: ({ signal }) =>
      fetchAllPages<FctExecutionRequestRejectedTransaction>(
        fctExecutionRequestRejectedTransactionServiceList,
        {
          query: {
            slot_start_date_time_gte: from - OUTCOME_SECONDS,
            slot_start_date_time_lt: to,
            order_by: 'slot_start_date_time, request_type, position_in_block',
            page_size: 10_000,
          },
        },
        'fct_execution_request_rejected_transaction',
        signal
      ),
    enabled,
    // The table waits for these, and a network without them fails every time
    retry: 1,
    refetchInterval: REFRESH_MS,
  });

  const counts = grain === 'hour' ? hourly : daily;
  return {
    counts: counts.data ?? NO_ROWS,
    rejected: rejected.data ?? NO_ROWS,
    transactions: transactions.data ?? NO_ROWS,
    isLoading: counts.isLoading,
    isLoadingRejected: rejected.isLoading || transactions.isLoading,
    error: counts.error as Error | null,
    rejectedError: rejected.error as Error | null,
  };
}
