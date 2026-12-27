import { useQuery } from '@tanstack/react-query';

import { fctOpWithdrawalServiceList } from '@/api/sdk.gen';
import { useNetwork } from '@/hooks/useNetwork';
import { BRIDGE_TABLES, type BridgeChain } from '@/pages/ethereum/bridges/constants';
import { samePlaceholder } from '@/pages/ethereum/bridges/utils/queries';

/**
 * The chains of `chains` whose open withdrawals proven before `before` aren't all checked against the rollup yet.
 * They are checked newest first, so the oldest one says it.
 */
export function useUncheckedChains(
  chains: readonly BridgeChain[],
  before: number,
  enabled: boolean
): { rows: BridgeChain[]; isLoading: boolean; error: Error | null } {
  const { currentNetwork } = useNetwork();
  const query = useQuery({
    queryKey: ['bridges', BRIDGE_TABLES.opWithdrawals, currentNetwork?.name, 'unchecked', chains, before],
    queryFn: async ({ signal }) => {
      const oldest = await Promise.all(
        chains.map(async chain => {
          const { data } = await fctOpWithdrawalServiceList({
            query: {
              chain_eq: chain,
              finalized_eq: false,
              l2_sent_confirmed_false_eq: false,
              last_proven_date_time_lt: before,
              order_by: 'last_proven_date_time',
              page_size: 1,
            },
            signal,
            throwOnError: true,
          });
          return data.fct_op_withdrawal?.[0];
        })
      );
      return chains.filter((_, i) => oldest[i] && typeof oldest[i].l2_sent !== 'boolean');
    },
    enabled: enabled && !!currentNetwork,
    placeholderData: samePlaceholder(currentNetwork?.name),
    retry: 2,
  });
  return { rows: query.data ?? [], isLoading: query.isLoading, error: query.error };
}
