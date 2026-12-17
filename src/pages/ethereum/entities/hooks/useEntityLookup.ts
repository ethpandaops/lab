import { useQuery } from '@tanstack/react-query';

import { dimEntityAliasServiceListOptions, dimValidatorLabelServiceListOptions } from '@/api/@tanstack/react-query.gen';
import type { DimValidatorLabel } from '@/api/types.gen';
import { useNetwork } from '@/hooks/useNetwork';

import { useValidatorLabels } from './useValidatorLabels';

/** A retired whale name: `whale_` and the start of a withdrawal address, which the current whale label spells out */
const SHORT_WHALE = /^whale_0x[0-9a-f]{1,39}$/i;

export interface UseEntityLookupResult {
  /** The organisation's label, when the name is a current organisation */
  label?: DimValidatorLabel;
  /** The organisation a retired entity name now maps to */
  redirectTo?: string;
  isLoading: boolean;
}

/**
 * Resolves an entity page's name: a current organisation by its label, or a retired MigaLabs name by the organisation
 * dim_entity_alias maps it to, or for a retired whale name the one whale label that starts with it. Otherwise the name
 * stays as it is.
 */
export function useEntityLookup(name: string): UseEntityLookupResult {
  const { currentNetwork } = useNetwork();
  const organisation = useValidatorLabels('organisation', name ? [name] : []);
  const label = organisation.labels.get(name);
  const settled = !!currentNetwork && !!name && !organisation.isLoading && !organisation.error && !label;

  const alias = useQuery({
    ...dimEntityAliasServiceListOptions({ query: { name_eq: name, page_size: 1 } }),
    enabled: settled,
    staleTime: Infinity,
  });
  const whale = useQuery({
    ...dimValidatorLabelServiceListOptions({
      query: { role_eq: 'organisation', label_like: `${name.toLowerCase()}%`, page_size: 2 },
    }),
    enabled: settled && SHORT_WHALE.test(name),
    staleTime: Infinity,
  });
  const whales = whale.data?.dim_validator_label ?? [];
  const target =
    alias.data?.dim_entity_alias?.[0]?.organisation || (whales.length === 1 ? whales[0]?.label : undefined);

  return {
    label,
    redirectTo: target && target !== name ? target : undefined,
    isLoading:
      organisation.isLoading || (alias.isLoading && !alias.failureReason) || (whale.isLoading && !whale.failureReason),
  };
}
