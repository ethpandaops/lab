import { useQuery } from '@tanstack/react-query';

import { dimEntityAliasServiceListOptions, dimValidatorLabelServiceListOptions } from '@/api/@tanstack/react-query.gen';
import type { DimValidatorLabel } from '@/api/types.gen';
import { useNetwork } from '@/hooks/useNetwork';

import { useValidatorLabels } from './useValidatorLabels';
import { ENTITY_GROUP_COLUMNS, type EntityGroup } from '@/pages/ethereum/entities/constants';

/** Most whale labels listed for an ambiguous retired whale name */
export const MAX_WHALE_MATCHES = 20;

/** A retired whale name: `whale_` and the start of a withdrawal address, which the current whale label spells out */
const SHORT_WHALE = /^whale_0x[0-9a-f]{1,39}$/i;

export interface UseEntityLookupResult {
  /** The organisation's label, when the name is a current organisation */
  label?: DimValidatorLabel;
  /** The organisation a retired entity name now maps to */
  redirectTo?: string;
  /** Whale labels a retired short whale name could mean, largest first, when it matches more than one */
  whaleMatches: DimValidatorLabel[];
  isLoading: boolean;
}

/**
 * Resolves an entity page's name: a current organisation by its label, or a retired MigaLabs name by the organisation
 * dim_entity_alias maps it to, or for a retired whale name the one whale label that starts with it, or every one when
 * several do. Otherwise the name stays as it is. An operator page's name only resolves to its label.
 */
export function useEntityLookup(name: string, group: EntityGroup = 'entity'): UseEntityLookupResult {
  const { currentNetwork } = useNetwork();
  const organisation = useValidatorLabels(ENTITY_GROUP_COLUMNS[group], name ? [name] : []);
  const label = organisation.labels.get(name);
  const settled =
    group === 'entity' && !!currentNetwork && !!name && !organisation.isLoading && !organisation.error && !label;

  const alias = useQuery({
    ...dimEntityAliasServiceListOptions({ query: { name_eq: name, page_size: 1 } }),
    enabled: settled,
    staleTime: Infinity,
  });
  const whale = useQuery({
    ...dimValidatorLabelServiceListOptions({
      query: {
        role_eq: 'organisation',
        label_like: `${name.toLowerCase()}%`,
        order_by: 'validator_count desc',
        page_size: MAX_WHALE_MATCHES,
      },
    }),
    enabled: settled && SHORT_WHALE.test(name),
    staleTime: Infinity,
  });
  const whales = whale.data?.dim_validator_label ?? [];
  // A disabled query still returns what an entity page cached for the same name
  const resolves = group === 'entity';
  const target = resolves
    ? alias.data?.dim_entity_alias?.[0]?.organisation || (whales.length === 1 ? whales[0]?.label : undefined)
    : undefined;

  return {
    label,
    redirectTo: target && target !== name ? target : undefined,
    whaleMatches: target || !resolves ? [] : whales.length > 1 ? whales : [],
    isLoading:
      organisation.isLoading || (alias.isLoading && !alias.failureReason) || (whale.isLoading && !whale.failureReason),
  };
}
