import { keepPreviousData, useQuery, type Query } from '@tanstack/react-query';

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
const GRAIN_SECONDS = { hour: 3600, day: 86_400 } as const;

/** What a query of a range reads: its grain, how many hours or days it has, and its start and end */
type RangeKey = [string, string, string | undefined, 'hour' | 'day', number, number, number];

/**
 * The rows a range showed until the ones from its new start or end arrive, as 24 hours move on every hour. None of
 * another network or range, which has another length and another start.
 */
const keepRange =
  ([, , network, grain, length, from]: RangeKey) =>
  <T>(rows: T | undefined, query: Query<T, Error, T, RangeKey> | undefined): T | undefined => {
    const [, , oldNetwork, oldGrain, oldLength, oldFrom] = query?.queryKey ?? [];
    const isSame = network === oldNetwork && grain === oldGrain && (length === oldLength || from === oldFrom);
    return isSame ? rows : undefined;
  };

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
  const rangeKey = (name: string): RangeKey => [
    'execution-requests',
    name,
    currentNetwork?.name,
    grain,
    starts.length,
    from,
    to,
  ];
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
    queryKey: rangeKey('rejected'),
    placeholderData: keepRange(rangeKey('rejected')),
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
    queryKey: rangeKey('rejected-transactions'),
    placeholderData: keepRange(rangeKey('rejected-transactions')),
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
    counts: counts.data ?? [],
    rejected: rejected.data ?? [],
    transactions: transactions.data ?? [],
    isLoading: counts.isLoading,
    // A network without transactions loads them again on every refresh, which is no reason to wait for them again
    isLoadingRejected: rejected.isLoading || (transactions.isLoading && !transactions.isFetched),
    error: counts.error as Error | null,
    rejectedError: rejected.error as Error | null,
  };
}
