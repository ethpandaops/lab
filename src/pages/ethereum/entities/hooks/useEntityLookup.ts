import { useQuery } from '@tanstack/react-query';

import { dimEntityAliasServiceListOptions } from '@/api/@tanstack/react-query.gen';
import type { DimValidatorLabel } from '@/api/types.gen';
import { useNetwork } from '@/hooks/useNetwork';

import { useValidatorLabels } from './useValidatorLabels';

export interface UseEntityLookupResult {
  /** The organisation's label, when the name is a current organisation */
  label?: DimValidatorLabel;
  /** The organisation a retired entity name now maps to */
  redirectTo?: string;
  isLoading: boolean;
}

/**
 * Resolves an entity page's name: a current organisation by its label, or a retired MigaLabs name by the organisation
 * dim_entity_alias maps it to. Neither leaves the name as it is.
 */
export function useEntityLookup(name: string): UseEntityLookupResult {
  const { currentNetwork } = useNetwork();
  const organisation = useValidatorLabels('organisation', name ? [name] : []);
  const label = organisation.labels.get(name);
  const settled = !!name && !organisation.isLoading && !organisation.error;

  const alias = useQuery({
    ...dimEntityAliasServiceListOptions({ query: { name_eq: name, page_size: 1 } }),
    enabled: !!currentNetwork && settled && !label,
    staleTime: Infinity,
  });
  const target = alias.data?.dim_entity_alias?.[0]?.organisation;

  return {
    label,
    redirectTo: target && target !== name ? target : undefined,
    isLoading: organisation.isLoading || (alias.isLoading && !alias.failureReason),
  };
}
