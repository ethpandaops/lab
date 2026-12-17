import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';

import { fctValidatorCountByCredentialTypeDailyServiceListOptions } from '@/api/@tanstack/react-query.gen';
import { fctValidatorStakeByEntityDailyServiceList } from '@/api/sdk.gen';
import type { FctValidatorStakeByEntityDaily } from '@/api/types.gen';
import { useNetwork } from '@/hooks/useNetwork';
import { CREDENTIAL_TYPES, type CredentialType } from '@/pages/ethereum/validators/utils/overview';
import { fetchAllPages } from '@/utils/api-pagination';

const GWEI = 1e9;

export interface EntityStakeDay {
  day: string;
  /** Active effective balance, in ETH */
  stakeEth: number;
  validators: number;
  /** Active validators and their effective balance in ETH, per credential type */
  byType: Record<CredentialType, { count: number; stakeEth: number }>;
}

/** The stake one operator organisation runs for the entity */
export interface EntityOperatorStake {
  operator: string;
  validators: number;
  /** Active effective balance, in ETH */
  stakeEth: number;
}

export interface UseEntityStakeHistoryResult {
  /** Every day the entity had active stake, oldest first */
  days: EntityStakeDay[];
  /** The newest day, with the entity's share of all active stake that day */
  latest?: EntityStakeDay & { share: number | null };
  /** Its stake on the newest day per operator organisation, largest first */
  operators: EntityOperatorStake[];
  isLoading: boolean;
  error: Error | null;
}

/**
 * An entity's active stake and validators on every day, in all and per credential type, and its share of all stake and
 * split by operator organisation on the newest one.
 */
export function useEntityStakeHistory(entity: string): UseEntityStakeHistoryResult {
  const { currentNetwork } = useNetwork();
  const stake = useQuery({
    queryKey: ['entities', 'entity-stake', currentNetwork?.name, entity],
    queryFn: ({ signal }) =>
      fetchAllPages<FctValidatorStakeByEntityDaily>(
        fctValidatorStakeByEntityDailyServiceList,
        // The daily table only filters its date key by value; every date starts with 20
        { query: { organisation_eq: entity, day_start_date_like: '20%', page_size: 10_000 } },
        'fct_validator_stake_by_entity_daily',
        signal
      ),
    enabled: !!currentNetwork && entity.length > 0,
  });

  const days = useMemo(() => {
    const byDay = new Map<string, EntityStakeDay>();
    for (const row of stake.data ?? []) {
      const day = row.day_start_date ?? '';
      const entry = byDay.get(day) ?? {
        day,
        stakeEth: 0,
        validators: 0,
        byType: Object.fromEntries(
          CREDENTIAL_TYPES.map(ct => [ct, { count: 0, stakeEth: 0 }])
        ) as EntityStakeDay['byType'],
      };
      const stakeEth = (row.active_effective_balance ?? 0) / GWEI;
      const count = row.active_validator_count ?? 0;
      entry.stakeEth += stakeEth;
      entry.validators += count;
      const ct = row.credential_type as CredentialType;
      if (CREDENTIAL_TYPES.includes(ct)) {
        entry.byType[ct].stakeEth += stakeEth;
        entry.byType[ct].count += count;
      }
      byDay.set(day, entry);
    }
    return [...byDay.values()].sort((a, b) => a.day.localeCompare(b.day));
  }, [stake.data]);

  const newest = days[days.length - 1];
  const operators = useMemo(() => {
    const byOperator = new Map<string, EntityOperatorStake>();
    for (const row of stake.data ?? []) {
      if (!newest || row.day_start_date !== newest.day) continue;
      const operator = row.operator_organisation || 'unknown';
      const entry = byOperator.get(operator) ?? { operator, validators: 0, stakeEth: 0 };
      entry.validators += row.active_validator_count ?? 0;
      entry.stakeEth += (row.active_effective_balance ?? 0) / GWEI;
      byOperator.set(operator, entry);
    }
    return [...byOperator.values()].filter(o => o.validators > 0).sort((a, b) => b.stakeEth - a.stakeEth);
  }, [stake.data, newest]);
  const totals = useQuery({
    ...fctValidatorCountByCredentialTypeDailyServiceListOptions({
      query: { day_start_date_eq: newest?.day ?? '', page_size: 10 },
    }),
    enabled: !!newest,
  });
  const totalEth = (totals.data?.fct_validator_count_by_credential_type_daily ?? []).reduce(
    (sum, row) => sum + (row.active_effective_balance ?? 0) / GWEI,
    0
  );

  return {
    days,
    latest: newest && { ...newest, share: totalEth > 0 ? newest.stakeEth / totalEth : null },
    operators,
    isLoading: stake.isLoading || (!!newest && totals.isLoading),
    error: (stake.error ?? totals.error ?? null) as Error | null,
  };
}
