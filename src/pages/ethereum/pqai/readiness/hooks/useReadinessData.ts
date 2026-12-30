import { useMemo } from 'react';

import { useNetwork } from '@/hooks/useNetwork';
import {
  useConsolidationHistory,
  type ConsolidationDay,
} from '@/pages/ethereum/validators/hooks/useConsolidationHistory';
import {
  useConsolidationsByEntity,
  type EntityMoveDay,
} from '@/pages/ethereum/validators/hooks/useConsolidationsByEntity';
import { useCredentialHistory, type CredentialDay } from '@/pages/ethereum/validators/hooks/useCredentialHistory';
import { useEntityCredentials, type EntityCredentials } from '@/pages/ethereum/validators/hooks/useEntityCredentials';
import { rangeStartEpoch } from '@/pages/ethereum/validators/utils/consolidations';
import {
  PENCILED_IN_GLOAS,
  READINESS_RANGE_DAYS,
  type ReadinessRange,
} from '@/pages/ethereum/pqai/readiness/constants';
import { epochToTimestamp } from '@/utils';
import { toUtcDate } from '@/utils/time';

export interface ReadinessData {
  /** Every complete day of the range, oldest first */
  history: CredentialDay[];
  /** Consolidations each finished day since Electra */
  consolidations: ConsolidationDay[];
  /** Entities on the range's last day, with their stake on Electra's first day */
  entities: EntityCredentials[];
  /** Electra's first day, which the entities' stake is measured from */
  electraDay?: string;
  /** Stake each entity moved onto 0x02 each day since Electra, by the entity it left */
  moves: EntityMoveDay[];
  genesisTime: number;
  /** Glamsterdam's epoch, and whether it is only penciled in rather than scheduled in the network config */
  gloas: { epoch: number; penciledIn: boolean } | null;
  isLoading: boolean;
  error: Error | null;
}

/**
 * Stake by credential type, consolidations and entity stake over the range, never before Electra, what each entity
 * moved onto 0x02, and when Glamsterdam raises the consolidation churn.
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
  const consolidations = useConsolidationHistory(electraEpoch);
  const history = credentials.days;
  const electraDay =
    currentNetwork && electraEpoch !== undefined
      ? toUtcDate(epochToTimestamp(electraEpoch, currentNetwork.genesis_time))
      : undefined;
  const entities = useEntityCredentials(electraDay, history.at(-1)?.day);
  const moves = useConsolidationsByEntity();
  const genesisTime = currentNetwork?.genesis_time ?? 0;
  const finished = useMemo(
    () => consolidations.days.filter(d => toUtcDate(epochToTimestamp(d.epoch + 1, genesisTime)) !== d.day),
    [consolidations.days, genesisTime]
  );

  return {
    history,
    consolidations: finished,
    entities: entities.entities,
    electraDay,
    moves: moves.days,
    genesisTime,
    gloas:
      scheduledGloas !== undefined
        ? { epoch: scheduledGloas, penciledIn: false }
        : penciledGloas !== undefined
          ? { epoch: penciledGloas, penciledIn: true }
          : null,
    isLoading:
      !currentNetwork || credentials.isLoading || consolidations.isLoading || entities.isLoading || moves.isLoading,
    error: credentials.error ?? consolidations.error ?? entities.error ?? moves.error,
  };
}
