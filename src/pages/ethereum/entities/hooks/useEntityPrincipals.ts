import { useQuery } from '@tanstack/react-query';

import { dimValidatorAttributionServiceList } from '@/api/sdk.gen';
import type { DimValidatorAttribution } from '@/api/types.gen';
import { useNetwork } from '@/hooks/useNetwork';

/** Roles Stakalytics only fills in where it names someone */
type NamedRole = 'principal' | 'custodian';

/** Most labels of one role read for an organisation */
const MAX_LABELS = 10;

/**
 * Every label of `role` among the organisation's current attributions, one request per label: each asks for the
 * highest label not yet found, so an organisation with tens of thousands of validators under one principal costs one
 * row, not all of them. An unset label sorts last, so it ends the walk.
 */
async function distinctLabels(organisation: string, role: NamedRole, signal: AbortSignal): Promise<string[]> {
  const found: string[] = [];
  while (found.length < MAX_LABELS) {
    const excluded = ['unknown', ...found].join(',');
    const named = role === 'principal' ? { principal_not_in_values: excluded } : { custodian_not_in_values: excluded };
    const response = await dimValidatorAttributionServiceList({
      query: {
        validator_index_gte: 0,
        organisation_eq: organisation,
        ...named,
        order_by: `${role} desc`,
        page_size: 1,
      },
      signal,
      throwOnError: true,
    });
    const row: DimValidatorAttribution | undefined = response.data.dim_validator_attribution?.[0];
    const label = row?.[role];
    // The API trims and splits the exclusion list on commas, so a label it cannot exclude comes back again
    if (!label || found.includes(label)) break;
    found.push(label);
  }
  return found;
}

export interface UseEntityPrincipalsResult {
  /** Whose ETH the organisation stakes, where Stakalytics names someone */
  principals: string[];
  /** Who holds the withdrawal addresses for others, where Stakalytics names someone */
  custodians: string[];
  isLoading: boolean;
  error: Error | null;
}

/**
 * The principals and custodians Stakalytics names behind an organisation's validators; empty for most organisations.
 */
export function useEntityPrincipals(organisation: string): UseEntityPrincipalsResult {
  const { currentNetwork } = useNetwork();
  const query = useQuery({
    queryKey: ['entities', 'principals', currentNetwork?.name, organisation],
    queryFn: async ({ signal }) => {
      const [principals, custodians] = await Promise.all([
        distinctLabels(organisation, 'principal', signal),
        distinctLabels(organisation, 'custodian', signal),
      ]);
      return { principals, custodians };
    },
    enabled: !!currentNetwork && organisation.length > 0,
    staleTime: 10 * 60 * 1000,
  });

  return {
    principals: query.data?.principals ?? [],
    custodians: query.data?.custodians ?? [],
    isLoading: query.isLoading && !query.failureReason,
    error: (query.error ?? query.failureReason ?? null) as Error | null,
  };
}
