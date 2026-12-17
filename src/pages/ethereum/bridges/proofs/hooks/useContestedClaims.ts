import { useQuery } from '@tanstack/react-query';

import { fctArbitrumAssertionServiceList, fctOpDisputeGameServiceList } from '@/api/sdk.gen';
import type { FctArbitrumAssertion, FctOpDisputeGame } from '@/api/types.gen';
import { useNetwork } from '@/hooks/useNetwork';
import { fetchAllPages } from '@/utils/api-pagination';
import { samePlaceholder } from '@/pages/ethereum/bridges/utils/queries';

/**
 * Dispute games created in [since, until) (unix seconds) that drew a move, and every Arbitrum assertion made then; each
 * read only when its table has rows.
 */
export function useContestedClaims(
  since: number,
  until: number,
  { games: gamesEnabled, assertions: assertionsEnabled }: { games: boolean; assertions: boolean }
): { games: FctOpDisputeGame[]; assertions: FctArbitrumAssertion[]; isLoading: boolean; error: Error | null } {
  const { currentNetwork } = useNetwork();
  const games = useQuery({
    queryKey: ['bridges', 'fct_op_dispute_game', currentNetwork?.name, since, until],
    queryFn: ({ signal }) =>
      fetchAllPages<FctOpDisputeGame>(
        fctOpDisputeGameServiceList,
        { query: { created_date_time_gte: since, created_date_time_lt: until, move_count_gt: 0, page_size: 10_000 } },
        'fct_op_dispute_game',
        signal
      ),
    enabled: gamesEnabled && !!currentNetwork,
    placeholderData: samePlaceholder(currentNetwork?.name),
    retry: 2,
  });
  const assertions = useQuery({
    queryKey: ['bridges', 'fct_arbitrum_assertion', currentNetwork?.name, since, until],
    queryFn: ({ signal }) =>
      fetchAllPages<FctArbitrumAssertion>(
        fctArbitrumAssertionServiceList,
        { query: { block_date_time_gte: since, block_date_time_lt: until, page_size: 10_000 } },
        'fct_arbitrum_assertion',
        signal
      ),
    enabled: assertionsEnabled && !!currentNetwork,
    placeholderData: samePlaceholder(currentNetwork?.name),
    retry: 2,
  });
  return {
    games: games.data ?? [],
    assertions: assertions.data ?? [],
    isLoading: games.isLoading || assertions.isLoading,
    error: games.error ?? assertions.error,
  };
}
