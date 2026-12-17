import { useQuery } from '@tanstack/react-query';

import { fctOpWithdrawalServiceList } from '@/api/sdk.gen';
import type { FctOpWithdrawal } from '@/api/types.gen';
import { useNetwork } from '@/hooks/useNetwork';
import { fetchAllPages } from '@/utils/api-pagination';
import { BRIDGE_TABLES } from '@/pages/ethereum/bridges/constants';
import { samePlaceholder } from '@/pages/ethereum/bridges/utils/queries';

/** Every OP Stack withdrawal that matches `filters`, which bound a time column so the key changes with the day */
export function useWithdrawals(
  filters: Record<string, unknown>,
  enabled: boolean
): { rows: FctOpWithdrawal[]; isLoading: boolean; error: Error | null } {
  const { currentNetwork } = useNetwork();
  const query = useQuery({
    queryKey: ['bridges', BRIDGE_TABLES.opWithdrawals, currentNetwork?.name, filters],
    queryFn: ({ signal }) =>
      fetchAllPages<FctOpWithdrawal>(
        fctOpWithdrawalServiceList,
        {
          query: {
            chain_ne: '',
            ...filters,
            order_by: 'last_proven_date_time',
            page_size: 10_000,
          },
        },
        BRIDGE_TABLES.opWithdrawals,
        signal
      ),
    enabled: enabled && !!currentNetwork,
    placeholderData: samePlaceholder(currentNetwork?.name),
    retry: 2,
  });
  return { rows: query.data ?? [], isLoading: query.isLoading, error: query.error };
}
