import { useMemo } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { fctValidatorConsolidationByEntityDailyServiceList } from '@/api/sdk.gen';
import type { FctValidatorConsolidationByEntityDaily } from '@/api/types.gen';
import { useNetwork } from '@/hooks/useNetwork';
import { isEntityGroup } from '@/pages/ethereum/clients/utils/client-share';
import { fetchAllPages } from '@/utils/api-pagination';

const GWEI = 1e9;

export interface EntityMoveDay {
  day: string;
  /** Entity of the validators the stake left, wherever it landed */
  entity: string;
  /** Stake of 0x01 validators consolidated into 0x02 ones, in ETH */
  consolidatedEth: number;
  /** Stake of 0x01 validators that switched to 0x02 credentials in place, in ETH */
  switchedEth: number;
  /** Stake of 0x02 validators consolidated into other 0x02 ones, in ETH: churn spent on stake already on 0x02 */
  mergedEth: number;
}

/**
 * Stake moved onto compounding (0x02) credentials each day since Electra, credited to the entity of the validators it
 * left: every entity's, one entity's, or each member's of a group value such as "*lido". Includes today's partial day.
 */
export function useConsolidationsByEntity(entity?: string): {
  days: EntityMoveDay[];
  isLoading: boolean;
  error: Error | null;
} {
  const { currentNetwork } = useNetwork();
  const filter =
    entity === undefined ? {} : isEntityGroup(entity) ? { entity_like: `%${entity.slice(1)}%` } : { entity_eq: entity };

  const query = useQuery({
    queryKey: ['validators', 'consolidations-by-entity', currentNetwork?.name, entity ?? '*'],
    queryFn: ({ signal }) =>
      fetchAllPages<FctValidatorConsolidationByEntityDaily>(
        fctValidatorConsolidationByEntityDailyServiceList,
        { query: { ...filter, day_start_date_like: '20%', page_size: 10_000 } },
        'fct_validator_consolidation_by_entity_daily',
        signal
      ),
    enabled: !!currentNetwork,
    placeholderData: keepPreviousData,
  });

  const days = useMemo(
    () =>
      (query.data ?? []).map(row => ({
        day: row.day_start_date ?? '',
        entity: row.entity || 'unknown',
        consolidatedEth: (row.consolidated_effective_balance ?? 0) / GWEI,
        switchedEth: (row.switched_effective_balance ?? 0) / GWEI,
        mergedEth: (row.merged_effective_balance ?? 0) / GWEI,
      })),
    [query.data]
  );

  return { days, isLoading: query.isLoading, error: query.error as Error | null };
}
