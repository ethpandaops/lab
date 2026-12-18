import { useMemo } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { fctValidatorConsolidationByEntityDailyServiceList } from '@/api/sdk.gen';
import type { FctValidatorConsolidationByEntityDaily } from '@/api/types.gen';
import { useNetwork } from '@/hooks/useNetwork';
import { fetchAllPages } from '@/utils/api-pagination';
import { entityQuery } from '@/pages/ethereum/clients/utils/client-share';
import { ENTITY_GROUP_COLUMNS, type EntityGroup } from '@/pages/ethereum/entities/constants';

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
 * left: every entity's, or one entity's or operator's, credited to that one. Includes today's partial day.
 */
export function useConsolidationsByEntity(
  entity?: string,
  group: EntityGroup = 'entity'
): {
  days: EntityMoveDay[];
  isLoading: boolean;
  error: Error | null;
} {
  const { currentNetwork } = useNetwork();
  const filter = entity === undefined ? {} : entityQuery(entity, group);

  const query = useQuery({
    queryKey: ['validators', 'consolidations-by-entity', currentNetwork?.name, group, entity ?? '*'],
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

  const days = useMemo(() => {
    const byDayEntity = new Map<string, EntityMoveDay>();
    for (const row of query.data ?? []) {
      const day = row.day_start_date ?? '';
      const entity = row[ENTITY_GROUP_COLUMNS[group]] || 'unknown';
      const key = `${day}|${entity}`;
      const entry = byDayEntity.get(key) ?? { day, entity, consolidatedEth: 0, switchedEth: 0, mergedEth: 0 };
      entry.consolidatedEth += (row.consolidated_effective_balance ?? 0) / GWEI;
      entry.switchedEth += (row.switched_effective_balance ?? 0) / GWEI;
      entry.mergedEth += (row.merged_effective_balance ?? 0) / GWEI;
      byDayEntity.set(key, entry);
    }
    return [...byDayEntity.values()];
  }, [query.data, group]);

  return { days, isLoading: query.isLoading, error: query.error as Error | null };
}
