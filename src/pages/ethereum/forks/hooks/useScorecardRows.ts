import { useQueries } from '@tanstack/react-query';

import {
  fctAttestationVoteCorrectnessByClientDailyServiceListOptions,
  fctBlobCountDailyServiceListOptions,
  fctBlockAccessListDailyServiceListOptions,
  fctBlockFirstSeenBySlotInEpochDailyServiceListOptions,
  fctBlockProposalByClientDailyServiceListOptions,
  fctBlockProposalStatusDailyServiceListOptions,
  fctBuilderPerformanceDailyServiceListOptions,
  fctContractDeploymentSizeDailyServiceListOptions,
  fctExecutionBlockSizeDailyServiceListOptions,
  fctExecutionGasDimensionDailyServiceListOptions,
  fctExecutionGasLimitDailyServiceListOptions,
  fctExecutionGasUsedDailyServiceListOptions,
  fctExecutionTransactionsDailyServiceListOptions,
  fctSlotPayloadOutcomeBySlotInEpochDailyServiceListOptions,
  fctTransactionFailureDailyServiceListOptions,
} from '@/api/@tanstack/react-query.gen';
import { useBounds } from '@/hooks/useBounds';
import { SCORECARD_TABLES, type ScorecardRows } from '@/pages/ethereum/forks/utils/scorecard';
import { GLAMSTERDAM_RETRY } from '@/utils/glamsterdam';

type ScorecardSource = keyof ScorecardRows;

/** How one table's read is going: no rows on the network yet, loading, failed, or loaded */
export type ScorecardSourceState = 'missing' | 'loading' | 'error' | 'ready';

/**
 * Each scorecard table's rows for `days`, and how each table's read is going, so one table that fails or is slow
 * holds back only its own rows. Tables without rows on the network are not read. Disabled without days.
 */
export function useScorecardRows(days: string[]): {
  rows: ScorecardRows;
  states: Record<ScorecardSource, ScorecardSourceState>;
  isLoading: boolean;
} {
  const bounds = useBounds();
  const query = { day_start_date_in_values: days.join(','), page_size: 10_000 };
  const has = (key: ScorecardSource): boolean => !!bounds.data?.[SCORECARD_TABLES[key]];
  const options = (key: ScorecardSource): { enabled: boolean; retry: number } => ({
    enabled: days.length > 0 && has(key),
    retry: GLAMSTERDAM_RETRY,
  });

  const [
    gasUsed,
    gasLimit,
    transactions,
    proposalStatus,
    outcomes,
    votes,
    firstSeen,
    blobs,
    blockSize,
    proposals,
    builders,
    accessLists,
    gasDimensions,
    contractSizes,
    failures,
  ] = useQueries({
    queries: [
      { ...fctExecutionGasUsedDailyServiceListOptions({ query }), ...options('gasUsed') },
      { ...fctExecutionGasLimitDailyServiceListOptions({ query }), ...options('gasLimit') },
      { ...fctExecutionTransactionsDailyServiceListOptions({ query }), ...options('transactions') },
      { ...fctBlockProposalStatusDailyServiceListOptions({ query }), ...options('proposalStatus') },
      { ...fctSlotPayloadOutcomeBySlotInEpochDailyServiceListOptions({ query }), ...options('outcomes') },
      {
        ...fctAttestationVoteCorrectnessByClientDailyServiceListOptions({ query: { ...query, layer_eq: 'consensus' } }),
        ...options('votes'),
      },
      { ...fctBlockFirstSeenBySlotInEpochDailyServiceListOptions({ query }), ...options('firstSeen') },
      { ...fctBlobCountDailyServiceListOptions({ query }), ...options('blobs') },
      { ...fctExecutionBlockSizeDailyServiceListOptions({ query }), ...options('blockSize') },
      {
        ...fctBlockProposalByClientDailyServiceListOptions({ query: { ...query, layer_eq: 'consensus' } }),
        ...options('proposals'),
      },
      { ...fctBuilderPerformanceDailyServiceListOptions({ query }), ...options('builders') },
      { ...fctBlockAccessListDailyServiceListOptions({ query }), ...options('accessLists') },
      { ...fctExecutionGasDimensionDailyServiceListOptions({ query }), ...options('gasDimensions') },
      { ...fctContractDeploymentSizeDailyServiceListOptions({ query }), ...options('contractSizes') },
      { ...fctTransactionFailureDailyServiceListOptions({ query }), ...options('failures') },
    ],
  });
  const queries: Record<ScorecardSource, { isLoading: boolean; isError: boolean }> = {
    gasUsed,
    gasLimit,
    transactions,
    proposalStatus,
    outcomes,
    votes,
    firstSeen,
    blobs,
    blockSize,
    proposals,
    builders,
    accessLists,
    gasDimensions,
    contractSizes,
    failures,
  };
  const state = (key: ScorecardSource): ScorecardSourceState => {
    if (!has(key)) return 'missing';
    if (queries[key].isError) return 'error';
    return queries[key].isLoading ? 'loading' : 'ready';
  };

  return {
    rows: {
      gasUsed: gasUsed.data?.fct_execution_gas_used_daily ?? [],
      gasLimit: gasLimit.data?.fct_execution_gas_limit_daily ?? [],
      transactions: transactions.data?.fct_execution_transactions_daily ?? [],
      proposalStatus: proposalStatus.data?.fct_block_proposal_status_daily ?? [],
      outcomes: outcomes.data?.fct_slot_payload_outcome_by_slot_in_epoch_daily ?? [],
      votes: votes.data?.fct_attestation_vote_correctness_by_client_daily ?? [],
      firstSeen: firstSeen.data?.fct_block_first_seen_by_slot_in_epoch_daily ?? [],
      blobs: blobs.data?.fct_blob_count_daily ?? [],
      blockSize: blockSize.data?.fct_execution_block_size_daily ?? [],
      proposals: proposals.data?.fct_block_proposal_by_client_daily ?? [],
      builders: builders.data?.fct_builder_performance_daily ?? [],
      accessLists: accessLists.data?.fct_block_access_list_daily ?? [],
      gasDimensions: gasDimensions.data?.fct_execution_gas_dimension_daily ?? [],
      contractSizes: contractSizes.data?.fct_contract_deployment_size_daily ?? [],
      failures: failures.data?.fct_transaction_failure_daily ?? [],
    },
    states: Object.fromEntries(
      (Object.keys(SCORECARD_TABLES) as ScorecardSource[]).map(key => [key, state(key)])
    ) as Record<ScorecardSource, ScorecardSourceState>,
    isLoading: bounds.isPending,
  };
}
