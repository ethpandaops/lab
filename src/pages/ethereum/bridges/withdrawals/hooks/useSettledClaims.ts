import { useQuery } from '@tanstack/react-query';

import { fctOpDisputeGameServiceList, intOpWithdrawalProofServiceList } from '@/api/sdk.gen';
import type { FctOpDisputeGame, FctOpWithdrawal, IntOpWithdrawalProof } from '@/api/types.gen';
import { useNetwork } from '@/hooks/useNetwork';
import { fetchAllPages } from '@/utils/api-pagination';
import { BRIDGE_TABLES } from '@/pages/ethereum/bridges/constants';
import { claimedByOthers, settleClaims } from '@/pages/ethereum/bridges/withdrawals/utils/withdrawals';

/**
 * `rows`, showing the claim that still stands on those whose latest one was rejected. Only a withdrawal claimed by
 * several people can have one, as the bridge keeps each one's latest claim.
 */
export function useSettledClaims(
  rows: FctOpWithdrawal[],
  enabled: boolean
): { rows: FctOpWithdrawal[]; isLoading: boolean; error: Error | null } {
  const { currentNetwork } = useNetwork();
  const claimed = rows.filter(claimedByOthers);
  const hashes = [...new Set(claimed.map(row => row.withdrawal_hash ?? ''))].sort();
  const first = Math.min(...claimed.map(row => row.first_proven_block_number ?? 0));
  const last = Math.max(...claimed.map(row => row.last_proven_block_number ?? 0));
  const query = useQuery({
    queryKey: ['bridges', BRIDGE_TABLES.disputeGames, currentNetwork?.name, 'claims', hashes, first, last],
    queryFn: async ({ signal }) => {
      const proofs = await fetchAllPages<IntOpWithdrawalProof>(
        intOpWithdrawalProofServiceList,
        {
          query: {
            block_number_gte: first,
            block_number_lte: last,
            withdrawal_hash_in_values: hashes.join(','),
            page_size: 10_000,
          },
        },
        'int_op_withdrawal_proof',
        signal
      );
      const addresses = [...new Set(proofs.map(proof => proof.dispute_game_address).filter(Boolean))];
      const games = await fetchAllPages<FctOpDisputeGame>(
        fctOpDisputeGameServiceList,
        { query: { factory_ne: '', game_address_in_values: addresses.join(','), page_size: 10_000 } },
        BRIDGE_TABLES.disputeGames,
        signal
      );
      return { proofs, games };
    },
    enabled: enabled && !!currentNetwork && hashes.length > 0,
    retry: 2,
  });
  return {
    rows: query.data ? settleClaims(rows, query.data.proofs, query.data.games) : rows,
    isLoading: query.isLoading,
    error: query.error,
  };
}
