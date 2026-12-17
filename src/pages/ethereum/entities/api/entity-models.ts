/**
 * Per-entity performance tables, keyed by organisation and operator organisation, in the shape `fetchAllPages` takes.
 */
import {
  fctAttestationVoteCorrectnessByEntityDailyServiceList,
  fctBlockProposalByEntityDailyServiceList,
  fctBlockProposerByEntityServiceList,
  fctValidatorPerformanceByEntityRollingServiceList,
} from '@/api/sdk.gen';
import type { fetchAllPages } from '@/utils/api-pagination';

export type {
  FctAttestationVoteCorrectnessByEntityDaily,
  FctBlockProposalByEntityDaily,
  FctBlockProposerByEntity,
  FctValidatorPerformanceByEntityRolling,
} from '@/api/types.gen';

type ListFn = Parameters<typeof fetchAllPages>[0];

export const ENTITY_TABLES = {
  rolling: 'fct_validator_performance_by_entity_rolling',
  attestationsDaily: 'fct_attestation_vote_correctness_by_entity_daily',
  proposalsDaily: 'fct_block_proposal_by_entity_daily',
  proposers: 'fct_block_proposer_by_entity',
} as const;

export const fctValidatorPerformanceByEntityRollingList = fctValidatorPerformanceByEntityRollingServiceList as ListFn;
export const fctAttestationVoteCorrectnessByEntityDailyList =
  fctAttestationVoteCorrectnessByEntityDailyServiceList as ListFn;
export const fctBlockProposalByEntityDailyList = fctBlockProposalByEntityDailyServiceList as ListFn;
export const fctBlockProposerByEntityList = fctBlockProposerByEntityServiceList as ListFn;
