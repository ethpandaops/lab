import { useMemo } from 'react';
import { useValidatorLabels } from '@/pages/ethereum/entities/hooks/useValidatorLabels';
import { toEntityOptions, type EntityOption } from '@/pages/ethereum/clients/utils/client-share';

export interface UseEntityOptionsResult {
  /** Entities with active validators, largest first */
  options: EntityOption[];
  isLoading: boolean;
}

/**
 * Entities to filter the page by: every named organisation with active validators, by its display name.
 */
export function useEntityOptions(): UseEntityOptionsResult {
  const { labels, isLoading } = useValidatorLabels('organisation');
  // Memoised: the entity pickers filter this list on every keystroke
  const options = useMemo(() => toEntityOptions(labels.values()), [labels]);
  return { options, isLoading };
}
