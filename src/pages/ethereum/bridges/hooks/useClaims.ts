import { useQuery } from '@tanstack/react-query';

import { fctArbitrumAssertionServiceList, fctOpDisputeGameServiceList } from '@/api/sdk.gen';
import type { FctArbitrumAssertion, FctOpDisputeGame } from '@/api/types.gen';
import { useNetwork } from '@/hooks/useNetwork';
import { fetchAllPages } from '@/utils/api-pagination';
import { BRIDGE_TABLES } from '@/pages/ethereum/bridges/constants';
import { toClaims, type Claim } from '@/pages/ethereum/bridges/utils/bridges';
import { samePlaceholder } from '@/pages/ethereum/bridges/utils/queries';

/**
 * Every OP Stack dispute game and Arbitrum assertion created in [since, until) (unix seconds), as claims, oldest first;
 * each table read only when it has rows
 */
export function useClaims(
  since: number,
  until: number,
  { games: gamesEnabled, assertions: assertionsEnabled }: { games: boolean; assertions: boolean }
): { claims: Claim[]; isLoading: boolean; error: Error | null } {
  const { currentNetwork } = useNetwork();
  const games = useQuery({
    queryKey: ['bridges', BRIDGE_TABLES.disputeGames, currentNetwork?.name, since, until],
    queryFn: ({ signal }) =>
      fetchAllPages<FctOpDisputeGame>(
        fctOpDisputeGameServiceList,
        { query: { factory_ne: '', created_date_time_gte: since, created_date_time_lt: until, page_size: 10_000 } },
        BRIDGE_TABLES.disputeGames,
        signal
      ),
    enabled: gamesEnabled && !!currentNetwork,
    placeholderData: samePlaceholder(currentNetwork?.name),
    retry: 2,
  });
  const assertions = useQuery({
    queryKey: ['bridges', BRIDGE_TABLES.assertions, currentNetwork?.name, since, until],
    queryFn: ({ signal }) =>
      fetchAllPages<FctArbitrumAssertion>(
        fctArbitrumAssertionServiceList,
        { query: { chain_ne: '', block_date_time_gte: since, block_date_time_lt: until, page_size: 10_000 } },
        BRIDGE_TABLES.assertions,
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
