import { useQuery } from '@tanstack/react-query';
import {
  dimContractOwnerServiceList,
  fctAddressCallByCallerDailyServiceList,
  fctAddressCallDailyServiceList,
} from '@/api/sdk.gen';
import { useTableBounds } from '@/hooks/useBounds';
import { useNetwork } from '@/hooks/useNetwork';
import { largestCallers, summariseCalls, type ContractCalls } from '@/pages/ethereum/contracts/utils/contract-calls';
import { completeUtcDays } from '@/utils/time';

/** Complete UTC days the callers are counted over */
const CALL_DAYS = 30;

/** Callers listed by address */
const LISTED_CALLERS = 10;

/** Largest daily rows read to find the candidates */
const CANDIDATE_ROWS = 2000;

/** Candidates whose every row is read before the largest are listed: at 4 call types over 30 days, one page of rows */
const CANDIDATE_CALLERS = 80;

/**
 * Who called a contract over the last `CALL_DAYS` complete UTC days. `isAvailable` is false on a network without call
 * tables. A popular contract has more callers than can be read, so its largest daily rows pick candidates, which are
 * then ranked by all of their calls.
 */
export function useContractCalls(address: string): {
  data: ContractCalls | undefined;
  isLoading: boolean;
  isAvailable: boolean;
  error: Error | null;
} {
  const network = useNetwork().currentNetwork?.name;
  const bounds = useTableBounds('fct_address_call_by_caller_daily');
  const days = completeUtcDays(CALL_DAYS);
  const query = useQuery({
    queryKey: ['contract', 'calls', network, address, days.at(-1)],
    queryFn: async ({ signal }) => {
      const range = { address_eq: address, day_start_date_in_values: days.join(',') };
      const [totals, largest] = await Promise.all([
        fctAddressCallDailyServiceList({ query: { ...range, page_size: 1000 }, signal, throwOnError: true }),
        fctAddressCallByCallerDailyServiceList({
          query: { ...range, order_by: 'call_count desc', page_size: CANDIDATE_ROWS },
          signal,
          throwOnError: true,
        }),
      ]);
      const candidates = largestCallers(largest.data.fct_address_call_by_caller_daily ?? [], CANDIDATE_CALLERS).join(
        ','
      );
      if (!candidates) return summariseCalls(days, totals.data.fct_address_call_daily ?? [], [], [], LISTED_CALLERS);
      const [callers, owners] = await Promise.all([
        fctAddressCallByCallerDailyServiceList({
          query: { ...range, caller_address_in_values: candidates, page_size: 10_000 },
          signal,
          throwOnError: true,
        }),
        dimContractOwnerServiceList({
          query: { contract_address_in_values: candidates, page_size: 100 },
          signal,
          throwOnError: true,
        }),
      ]);
      return summariseCalls(
        days,
        totals.data.fct_address_call_daily ?? [],
        callers.data.fct_address_call_by_caller_daily ?? [],
        owners.data.dim_contract_owner ?? [],
        LISTED_CALLERS
      );
    },
    enabled: !!network && !!bounds.data,
    retry: 2,
  });
  return {
    data: query.data,
    isLoading: bounds.isLoading || query.isLoading,
    isAvailable: bounds.isLoading || !!bounds.data,
    error: bounds.error ? new Error('Table bounds are unavailable') : query.error,
  };
}
