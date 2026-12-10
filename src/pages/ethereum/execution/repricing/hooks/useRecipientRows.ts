import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { fctTransactionOutOfGasByAddressDailyServiceList } from '@/api/sdk.gen';
import type { FctTransactionOutOfGasByAddressDaily } from '@/api/types.gen';
import { useNetwork } from '@/hooks/useNetwork';
import { fetchAllPages } from '@/utils/api-pagination';
import { GLAMSTERDAM_RETRY, spanDays, type DaySpan } from '@/utils/glamsterdam';

/**
 * Every recipient with a failed transaction on each day of `span`. The rollup keeps one row per recipient a day, so
 * this reads every page of it, which is why the recipients table's window stays at a month or less. Disabled
 * without a span; keeps the previous window on screen while the next loads.
 */
export function useRecipientRows(span: DaySpan | null): {
  rows: FctTransactionOutOfGasByAddressDaily[];
  isLoading: boolean;
  error: Error | null;
} {
  const { currentNetwork } = useNetwork();
  const query = useQuery({
    queryKey: ['repricing', 'recipient-rows', currentNetwork?.name, span?.from, span?.to],
    queryFn: ({ signal }) =>
      fetchAllPages<FctTransactionOutOfGasByAddressDaily>(
        fctTransactionOutOfGasByAddressDailyServiceList,
        {
          query: {
            day_start_date_in_values: span ? spanDays(span).join(',') : undefined,
            order_by: 'day_start_date, to_address',
            page_size: 10_000,
          },
        },
        'fct_transaction_out_of_gas_by_address_daily',
        signal
      ),
    enabled: !!span && !!currentNetwork,
    retry: GLAMSTERDAM_RETRY,
    placeholderData: keepPreviousData,
  });
  return { rows: query.data ?? [], isLoading: query.isLoading, error: query.error as Error | null };
}
