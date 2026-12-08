import { useMemo } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { fctValidatorStakeByEntityDailyServiceList } from '@/api/sdk.gen';
import type { FctValidatorStakeByEntityDaily } from '@/api/types.gen';
import { useNetwork } from '@/hooks/useNetwork';
import { entityGroupOf, isEntityGroup } from '@/pages/ethereum/clients/utils/client-share';
import { CREDENTIAL_TYPES, type CredentialType } from '@/pages/ethereum/validators/utils/overview';
import { fetchAllPages } from '@/utils/api-pagination';

const GWEI = 1e9;

export interface EntityCredentials {
  /** Entity name, or a group value such as "*lido" holding its members */
  entity: string;
  /** Active validators and their effective balance in ETH per credential type, on the last day */
  byType: Record<CredentialType, { count: number; stakeEth: number }>;
  validators: number;
  stakeEth: number;
  /** Stake and its compounding part on the first day, in ETH; null when the entity had no stake then */
  start: { stakeEth: number; compoundingEth: number } | null;
}

const emptyTypes = (): EntityCredentials['byType'] =>
  Object.fromEntries(CREDENTIAL_TYPES.map(ct => [ct, { count: 0, stakeEth: 0 }])) as EntityCredentials['byType'];

/**
 * Each entity's active validators and stake by credential type on `toDay`, and its stake and compounding stake on
 * `fromDay`, with each group's members merged into one row; or, given a `group` value such as "*lido", each of its
 * members on its own row. Largest stake first.
 */
export function useEntityCredentials(
  fromDay: string | undefined,
  toDay: string | undefined,
  group?: string
): { entities: EntityCredentials[]; isLoading: boolean; error: Error | null } {
  const { currentNetwork } = useNetwork();
  const days = fromDay && toDay ? [...new Set([fromDay, toDay])] : [];
  const members = group !== undefined && isEntityGroup(group);

  const query = useQuery({
    queryKey: ['validators', 'entity-credentials', currentNetwork?.name, days.join(','), members ? group : ''],
    queryFn: async ({ signal }) => ({
      fromDay,
      toDay,
      rows: await fetchAllPages<FctValidatorStakeByEntityDaily>(
        fctValidatorStakeByEntityDailyServiceList,
        {
          query: {
            day_start_date_in_values: days.join(','),
            ...(members && { entity_like: `%${group.slice(1)}%` }),
            page_size: 10_000,
          },
        },
        'fct_validator_stake_by_entity_daily',
        signal
      ),
    }),
    enabled: days.length > 0,
    placeholderData: keepPreviousData,
  });

  const entities = useMemo(() => {
    const data = query.data;
    if (!data) return [];
    const latest = new Map<string, EntityCredentials>();
    const start = new Map<string, { stakeEth: number; compoundingEth: number }>();
    for (const row of data.rows) {
      const name = row.entity || 'unknown';
      const key = members ? name : (entityGroupOf(name) ?? name);
      const ct = row.credential_type as CredentialType;
      const stakeEth = (row.active_effective_balance ?? 0) / GWEI;
      if (row.day_start_date === data.fromDay) {
        const entry = start.get(key) ?? { stakeEth: 0, compoundingEth: 0 };
        entry.stakeEth += stakeEth;
        if (ct === '0x02') entry.compoundingEth += stakeEth;
        start.set(key, entry);
      }
      if (row.day_start_date === data.toDay) {
        const entry = latest.get(key) ?? {
          entity: key,
          byType: emptyTypes(),
          validators: 0,
          stakeEth: 0,
          start: null,
        };
        const count = row.active_validator_count ?? 0;
        if (CREDENTIAL_TYPES.includes(ct)) {
          entry.byType[ct].count += count;
          entry.byType[ct].stakeEth += stakeEth;
        }
        entry.validators += count;
        entry.stakeEth += stakeEth;
        latest.set(key, entry);
      }
    }
    return [...latest.values()]
      .filter(e => e.validators > 0)
      .map(e => {
        const before = start.get(e.entity);
        return { ...e, start: before?.stakeEth ? before : null };
      })
      .sort((a, b) => b.stakeEth - a.stakeEth);
  }, [query.data, members]);

  return { entities, isLoading: query.isLoading, error: query.error as Error | null };
}
