import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';

import { dimValidatorLabelServiceList } from '@/api/sdk.gen';
import type { DimValidatorLabel } from '@/api/types.gen';
import { useNetwork } from '@/hooks/useNetwork';
import { fetchAllPages } from '@/utils/api-pagination';

/** A role validators are attributed to */
export type LabelRole = 'organisation' | 'allocator' | 'operator_organisation' | 'operator' | 'principal' | 'custodian';

export interface UseValidatorLabelsResult {
  /** The role's labels by id */
  labels: Map<string, DimValidatorLabel>;
  isLoading: boolean;
  error: Error | null;
}

/**
 * Display names and evidence of one role's labels: every label of the role, or only the ids in `only`.
 */
export function useValidatorLabels(role: LabelRole, only?: string[]): UseValidatorLabelsResult {
  const { currentNetwork } = useNetwork();
  const ids = only === undefined ? undefined : [...new Set(only.filter(Boolean))].sort().join(',');

  const query = useQuery({
    queryKey: ['validator-labels', currentNetwork?.name, role, ids ?? '*'],
    queryFn: ({ signal }) =>
      fetchAllPages<DimValidatorLabel>(
        dimValidatorLabelServiceList,
        { query: { role_eq: role, ...(ids !== undefined && { label_in_values: ids }), page_size: 10_000 } },
        'dim_validator_label',
        signal
      ),
    enabled: !!currentNetwork && ids !== '',
    staleTime: 10 * 60 * 1000,
  });

  // Memoised so consumers get a stable map between renders
  const labels = useMemo(() => new Map((query.data ?? []).map(row => [row.label ?? '', row])), [query.data]);

  return {
    labels,
    isLoading: query.isLoading && !query.failureReason,
    error: (query.error ?? query.failureReason ?? null) as Error | null,
  };
}
