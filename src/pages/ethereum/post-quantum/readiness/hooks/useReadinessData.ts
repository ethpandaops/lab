import { useMemo } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { fctValidatorRewardTotalDailyServiceListOptions } from '@/api/@tanstack/react-query.gen';
import { useNetwork } from '@/hooks/useNetwork';
import {
  useConsolidationHistory,
  type ConsolidationDay,
} from '@/pages/ethereum/validators/hooks/useConsolidationHistory';
import { useCredentialHistory, type CredentialDay } from '@/pages/ethereum/validators/hooks/useCredentialHistory';
import { useEntityCredentials, type EntityCredentials } from '@/pages/ethereum/validators/hooks/useEntityCredentials';
import { rangeStartEpoch } from '@/pages/ethereum/validators/consolidations/utils/consolidations';
import {
  PENCILED_IN_GLOAS,
  READINESS_RANGE_DAYS,
  type ReadinessRange,
} from '@/pages/ethereum/post-quantum/readiness/constants';
import { currentUtcDate } from '@/utils/time';

const GWEI = 1e9;

export interface ReadinessData {
  /** Every complete day of the range, oldest first */
  history: CredentialDay[];
  /** Consolidations each day of the range */
  consolidations: ConsolidationDay[];
  /** Entities on the range's last day, with their stake on its first */
  entities: EntityCredentials[];
  /**
   * Consensus rewards paid on the range's days after its first, as a share of the average stake: how much a balance
   * grew from compounding alone between the range's first and last snapshots. Null until loaded.
   */
  rewardRate: number | null;
  genesisTime: number;
  /** Glamsterdam's epoch, and whether it is only penciled in rather than scheduled in the network config */
  gloas: { epoch: number; penciledIn: boolean } | null;
  isLoading: boolean;
  error: Error | null;
}

/**
 * Stake by credential type, consolidations, entity stake and consensus rewards over the range, never before Electra,
 * and when Glamsterdam raises the consolidation churn.
 */
export function useReadinessData(range: ReadinessRange): ReadinessData {
  const { currentNetwork } = useNetwork();
  const electraEpoch = currentNetwork?.forks?.consensus?.electra?.epoch;
  const scheduledGloas = currentNetwork?.forks?.consensus?.gloas?.epoch;
  const penciledGloas = currentNetwork ? PENCILED_IN_GLOAS[currentNetwork.name] : undefined;
  const fromEpoch =
    currentNetwork && electraEpoch !== undefined
      ? rangeStartEpoch(READINESS_RANGE_DAYS[range], electraEpoch, currentNetwork.genesis_time)
      : undefined;

  const credentials = useCredentialHistory(fromEpoch);
  const consolidations = useConsolidationHistory(fromEpoch);
  const history = credentials.days;
  const entities = useEntityCredentials(history[0]?.day, history.at(-1)?.day);
  const rewards = useQuery({
    ...fctValidatorRewardTotalDailyServiceListOptions({
      query: { day_start_date_ne: currentUtcDate(), order_by: 'day_start_date desc', page_size: history.length + 2 },
    }),
    enabled: history.length > 1,
    placeholderData: keepPreviousData,
  });

  const rewardRate = useMemo(() => {
    const rows = rewards.data?.fct_validator_reward_total_daily;
    if (!rows || history.length < 2) return null;
    const days = new Set(history.slice(1).map(d => d.day));
    const earnedEth =
      rows
        .filter(r => days.has(r.day_start_date ?? ''))
        .reduce(
          (sum, r) =>
            sum +
            (r.attestation_total ?? 0) +
            (r.sync_committee_reward ?? 0) +
            (r.sync_committee_penalty ?? 0) +
            (r.proposer_total ?? 0),
          0
        ) / GWEI;
    const averageStakeEth = history.reduce((sum, d) => sum + d.totalStakeEth, 0) / history.length;
    return averageStakeEth ? earnedEth / averageStakeEth : null;
  }, [rewards.data, history]);

  return {
    history,
    consolidations: consolidations.days,
    entities: entities.entities,
    rewardRate,
    genesisTime: currentNetwork?.genesis_time ?? 0,
    gloas:
      scheduledGloas !== undefined
        ? { epoch: scheduledGloas, penciledIn: false }
        : penciledGloas !== undefined
          ? { epoch: penciledGloas, penciledIn: true }
          : null,
    isLoading:
      !currentNetwork || credentials.isLoading || consolidations.isLoading || entities.isLoading || rewards.isLoading,
    error: credentials.error ?? consolidations.error ?? entities.error ?? (rewards.error as Error | null),
  };
}
