import { useNetwork } from '@/hooks/useNetwork';
import {
  useConsolidationHistory,
  type ConsolidationDay,
} from '@/pages/ethereum/validators/hooks/useConsolidationHistory';
import { useCredentialHistory, type CredentialDay } from '@/pages/ethereum/validators/hooks/useCredentialHistory';
import { useEntityCredentials, type EntityCredentials } from '@/pages/ethereum/validators/hooks/useEntityCredentials';
import { rangeStartEpoch } from '@/pages/ethereum/validators/consolidations/utils/consolidations';
import { PACE_DAYS, PENCILED_IN_GLOAS } from '@/pages/ethereum/post-quantum/readiness/constants';

export interface ReadinessData {
  /** Every complete day since Electra, oldest first */
  history: CredentialDay[];
  /** The day `PACE_DAYS` before the latest, or the earliest day when the history is shorter */
  paceStart: CredentialDay | undefined;
  latest: CredentialDay | undefined;
  /** Consolidations over the pace window */
  consolidations: ConsolidationDay[];
  entities: EntityCredentials[];
  genesisTime: number;
  /** Glamsterdam's epoch, and whether it is only penciled in rather than scheduled in the network config */
  gloas: { epoch: number; penciledIn: boolean } | null;
  isLoading: boolean;
  error: Error | null;
}

/**
 * The compounding stake since Electra, consolidations and entity stake over the last `PACE_DAYS`, and when Glamsterdam
 * raises the consolidation churn.
 */
export function useReadinessData(): ReadinessData {
  const { currentNetwork } = useNetwork();
  const electraEpoch = currentNetwork?.forks?.consensus?.electra?.epoch;
  const scheduledGloas = currentNetwork?.forks?.consensus?.gloas?.epoch;
  const penciledGloas = currentNetwork ? PENCILED_IN_GLOAS[currentNetwork.name] : undefined;

  const credentials = useCredentialHistory(electraEpoch);
  const consolidations = useConsolidationHistory(
    currentNetwork && electraEpoch !== undefined
      ? rangeStartEpoch(PACE_DAYS, electraEpoch, currentNetwork.genesis_time)
      : undefined
  );
  const history = credentials.days;
  const latest = history.at(-1);
  const paceStart = history.at(-1 - PACE_DAYS) ?? history[0];
  const entities = useEntityCredentials(paceStart?.day, latest?.day);

  return {
    history,
    paceStart,
    latest,
    consolidations: consolidations.days,
    entities: entities.entities,
    genesisTime: currentNetwork?.genesis_time ?? 0,
    gloas:
      scheduledGloas !== undefined
        ? { epoch: scheduledGloas, penciledIn: false }
        : penciledGloas !== undefined
          ? { epoch: penciledGloas, penciledIn: true }
          : null,
    isLoading: !currentNetwork || credentials.isLoading || consolidations.isLoading || entities.isLoading,
    error: credentials.error ?? consolidations.error ?? entities.error,
  };
}
