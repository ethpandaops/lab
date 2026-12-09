import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { fctExecutionTransactionsDailyServiceListOptions } from '@/api/@tanstack/react-query.gen';
import { fctTransactionOutOfGasByAddressDailyServiceList } from '@/api/sdk.gen';
import type { FctExecutionTransactionsDaily, FctTransactionOutOfGasByAddressDaily } from '@/api/types.gen';
import { useNetwork } from '@/hooks/useNetwork';
import { fetchAllPages } from '@/utils/api-pagination';
import { spanDays, type DaySpan } from '@/utils/glamsterdam';

/**
 * Every recipient with a failed transaction on each day of `span`, and each day's transaction count. The rollup keeps
 * one row per recipient a day, so this reads every page of it. Disabled without a span; keeps the previous range on
 * screen while the next loads.
 */
export function useFailureRows(span: DaySpan | null): {
  rows: FctTransactionOutOfGasByAddressDaily[];
  totals: FctExecutionTransactionsDaily[];
  isLoading: boolean;
  error: Error | null;
} {
  const { currentNetwork } = useNetwork();
  const rows = useQuery({
    queryKey: ['repricing', 'failure-rows', currentNetwork?.name, span?.from, span?.to],
    queryFn: ({ signal }) =>
      fetchAllPages<FctTransactionOutOfGasByAddressDaily>(
        fctTransactionOutOfGasByAddressDailyServiceList,
        {
          query: {
            day_start_date_in_values: span ? spanDays(span).join(',') : undefined,
            order_by: 'day_start_date',
            page_size: 10_000,
          },
        },
        'fct_transaction_out_of_gas_by_address_daily',
        signal
      ),
    enabled: !!span && !!currentNetwork,
    placeholderData: keepPreviousData,
  });
  const totals = useQuery({
    ...fctExecutionTransactionsDailyServiceListOptions({
      query: span
        ? { day_start_date_in_values: spanDays(span).join(','), order_by: 'day_start_date', page_size: 1_000 }
        : undefined,
    }),
    enabled: !!span,
    placeholderData: keepPreviousData,
  });

  return {
    rows: rows.data ?? [],
    totals: totals.data?.fct_execution_transactions_daily ?? [],
    isLoading: rows.isLoading || totals.isLoading,
    error: (rows.error ?? totals.error) as Error | null,
  };
}
