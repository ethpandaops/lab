import { useQuery } from '@tanstack/react-query';

import { fctOpWithdrawalServiceList } from '@/api/sdk.gen';
import type { FctOpWithdrawal } from '@/api/types.gen';
import { useNetwork } from '@/hooks/useNetwork';
import { fetchAllPages } from '@/utils/api-pagination';
import { samePlaceholder } from '@/pages/ethereum/bridges/utils/queries';

/** Every OP Stack withdrawal last proven in [since, until) (unix seconds) and not finalized yet */
export function useRecentWithdrawals(
  since: number,
  until: number,
  enabled: boolean
): { rows: FctOpWithdrawal[]; isLoading: boolean; error: Error | null } {
  const { currentNetwork } = useNetwork();
  const query = useQuery({
    queryKey: ['bridges', 'fct_op_withdrawal', currentNetwork?.name, since, until],
    queryFn: ({ signal }) =>
      fetchAllPages<FctOpWithdrawal>(
        fctOpWithdrawalServiceList,
        {
          query: {
            last_proven_date_time_gte: since,
            last_proven_date_time_lt: until,
            finalized_eq: false,
            order_by: 'last_proven_date_time',
            page_size: 10_000,
          },
        },
        'fct_op_withdrawal',
        signal
      ),
    enabled: enabled && !!currentNetwork,
    placeholderData: samePlaceholder(currentNetwork?.name),
    retry: 2,
  });
  return { rows: query.data ?? [], isLoading: query.isLoading, error: query.error };
}
