import { useQuery } from '@tanstack/react-query';

import { fctBridgeContractChangeServiceList } from '@/api/sdk.gen';
import type { FctBridgeContractChange } from '@/api/types.gen';
import { useNetwork } from '@/hooks/useNetwork';
import { fetchAllPages } from '@/utils/api-pagination';
import { BRIDGE_TABLES } from '@/pages/ethereum/bridges/constants';
import { samePlaceholder } from '@/pages/ethereum/bridges/utils/queries';

/** Every bridge contract change in [since, until) (unix seconds), oldest first. Disabled while `enabled` is false. */
export function useContractChanges(
  since: number,
  until: number,
  enabled: boolean
): { rows: FctBridgeContractChange[]; isLoading: boolean; error: Error | null } {
  const { currentNetwork } = useNetwork();
  const query = useQuery({
    queryKey: ['bridges', BRIDGE_TABLES.changes, currentNetwork?.name, since, until],
    queryFn: ({ signal }) =>
      fetchAllPages<FctBridgeContractChange>(
        fctBridgeContractChangeServiceList,
        {
          query: {
            block_date_time_gte: since,
            block_date_time_lt: until,
            order_by: 'block_date_time',
            page_size: 10_000,
          },
        },
        BRIDGE_TABLES.changes,
        signal
      ),
    enabled: enabled && !!currentNetwork,
    placeholderData: samePlaceholder(currentNetwork?.name),
    retry: 2,
  });
  return { rows: query.data ?? [], isLoading: query.isLoading, error: query.error };
}
