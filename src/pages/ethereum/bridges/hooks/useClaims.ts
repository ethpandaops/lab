import { useQuery } from '@tanstack/react-query';

import { fctArbitrumAssertionServiceList, fctOpDisputeGameServiceList } from '@/api/sdk.gen';
import type { FctArbitrumAssertion, FctOpDisputeGame } from '@/api/types.gen';
import { useNetwork } from '@/hooks/useNetwork';
import { fetchAllPages } from '@/utils/api-pagination';
import { toClaims, type Claim } from '@/pages/ethereum/bridges/utils/bridges';
import { samePlaceholder } from '@/pages/ethereum/bridges/utils/queries';

/**
 * Every OP Stack dispute game and Arbitrum assertion created from `since` (unix seconds) on, as claims, oldest first;
 * each table read only when it has rows
 */
export function useClaims(
  since: number,
  { games: gamesEnabled, assertions: assertionsEnabled }: { games: boolean; assertions: boolean }
): { claims: Claim[]; isLoading: boolean; error: Error | null } {
  const { currentNetwork } = useNetwork();
  const games = useQuery({
    queryKey: ['bridges', 'fct_op_dispute_game', currentNetwork?.name, since],
    queryFn: ({ signal }) =>
      fetchAllPages<FctOpDisputeGame>(
        fctOpDisputeGameServiceList,
        { query: { created_date_time_gte: since, page_size: 10_000 } },
        'fct_op_dispute_game',
        signal
      ),
    enabled: gamesEnabled && !!currentNetwork,
    placeholderData: samePlaceholder(currentNetwork?.name),
    retry: 2,
  });
  const assertions = useQuery({
    queryKey: ['bridges', 'fct_arbitrum_assertion', currentNetwork?.name, since],
    queryFn: ({ signal }) =>
      fetchAllPages<FctArbitrumAssertion>(
        fctArbitrumAssertionServiceList,
        { query: { block_date_time_gte: since, page_size: 10_000 } },
        'fct_arbitrum_assertion',
        signal
      ),
    enabled: assertionsEnabled && !!currentNetwork,
    placeholderData: samePlaceholder(currentNetwork?.name),
    retry: 2,
  });
  return {
    claims: toClaims(games.data ?? [], assertions.data ?? []),
    isLoading: games.isLoading || assertions.isLoading,
    error: games.error ?? assertions.error,
  };
}
