import { useNetwork } from '@/hooks/useNetwork';
import {
  useConsolidationHistory,
  type ConsolidationDay,
} from '@/pages/ethereum/validators/hooks/useConsolidationHistory';
import { useCredentialHistory, type CredentialDay } from '@/pages/ethereum/validators/hooks/useCredentialHistory';
import { useEntityCredentials, type EntityCredentials } from '@/pages/ethereum/validators/hooks/useEntityCredentials';
import { useRewardRate } from '@/pages/ethereum/validators/hooks/useRewardRate';
import { rangeStartEpoch } from '@/pages/ethereum/validators/consolidations/utils/consolidations';
import {
  PENCILED_IN_GLOAS,
  READINESS_RANGE_DAYS,
  type ReadinessRange,
} from '@/pages/ethereum/post-quantum/readiness/constants';
import { epochToTimestamp } from '@/utils';
import { toUtcDate } from '@/utils/time';

export interface ReadinessData {
  /** Every complete day of the range, oldest first */
  history: CredentialDay[];
  /** Consolidations each day of the range */
  consolidations: ConsolidationDay[];
  /** Entities on the range's last day, with their stake on its first */
  entities: EntityCredentials[];
  /** Entities on the range's last day, with their stake on Electra's first day */
  sinceElectra: EntityCredentials[];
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
  const electraDay =
    currentNetwork && electraEpoch !== undefined
      ? toUtcDate(epochToTimestamp(electraEpoch, currentNetwork.genesis_time))
      : undefined;
  const sinceElectra = useEntityCredentials(electraDay, history.at(-1)?.day);
  const rewards = useRewardRate(history);

  return {
    history,
    consolidations: consolidations.days,
    entities: entities.entities,
    sinceElectra: sinceElectra.entities,
    rewardRate: rewards.rewardRate,
    genesisTime: currentNetwork?.genesis_time ?? 0,
    gloas:
      scheduledGloas !== undefined
        ? { epoch: scheduledGloas, penciledIn: false }
        : penciledGloas !== undefined
          ? { epoch: penciledGloas, penciledIn: true }
          : null,
    isLoading:
      !currentNetwork ||
      credentials.isLoading ||
      consolidations.isLoading ||
      entities.isLoading ||
      sinceElectra.isLoading ||
      rewards.isLoading,
    error: credentials.error ?? consolidations.error ?? entities.error ?? sinceElectra.error ?? rewards.error,
  };
}
