import { useQuery } from '@tanstack/react-query';

import { fctOpWithdrawalServiceList } from '@/api/sdk.gen';
import type { FctOpWithdrawal } from '@/api/types.gen';
import { useNetwork } from '@/hooks/useNetwork';
import { fetchAllPages } from '@/utils/api-pagination';
import { samePlaceholder } from '@/pages/ethereum/bridges/utils/queries';

/** Every OP Stack withdrawal last proven from `since` (unix seconds) on that matches `filters` */
export function useWithdrawals(
  since: number,
  filters: Record<string, unknown>,
  enabled: boolean
): { rows: FctOpWithdrawal[]; isLoading: boolean; error: Error | null } {
  const { currentNetwork } = useNetwork();
  const query = useQuery({
    queryKey: ['bridges', 'fct_op_withdrawal', currentNetwork?.name, since, filters],
    queryFn: ({ signal }) =>
      fetchAllPages<FctOpWithdrawal>(
        fctOpWithdrawalServiceList,
        {
          query: {
            ...filters,
            last_proven_date_time_gte: since,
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
