import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';

import { fctValidatorCountByCredentialTypeDailyServiceListOptions } from '@/api/@tanstack/react-query.gen';
import { fctValidatorStakeByEntityDailyServiceList, fctValidatorStakeByLabelDailyServiceList } from '@/api/sdk.gen';
import type { FctValidatorStakeByEntityDaily, FctValidatorStakeByLabelDaily } from '@/api/types.gen';
import { useNetwork } from '@/hooks/useNetwork';
import { CREDENTIAL_TYPES, type CredentialType } from '@/pages/ethereum/validators/utils/overview';
import { fetchAllPages } from '@/utils/api-pagination';

import { ENTITY_GROUP_COLUMNS, type EntityGroup } from '@/pages/ethereum/entities/constants';
import { addDays, dayOf, daysBack } from '@/pages/ethereum/entities/utils/overview';
import { entityQuery } from '@/pages/ethereum/clients/utils/client-share';

const GWEI = 1e9;
const PAGE_SIZE = 10_000;
/** Ranges longer than this are read a year at a time instead of listing their days, to keep the URL short */
const MAX_LISTED_DAYS = 400;

export interface EntityStakeDay {
  day: string;
  /** Active effective balance, in ETH */
  stakeEth: number;
  validators: number;
  /** Active validators and their effective balance in ETH, per credential type */
  byType: Record<CredentialType, { count: number; stakeEth: number }>;
}

/** Stake under one organisation of the other grouping: an operator the entity uses, or an entity the operator runs */
export interface EntityStakeSplit {
  id: string;
  validators: number;
  /** Active effective balance, in ETH */
  stakeEth: number;
}

/** A day's active stake, without the split by credential type */
export type EntityStakeTotal = Pick<EntityStakeDay, 'day' | 'stakeEth' | 'validators'>;

interface QueryState {
  isLoading: boolean;
  error: Error | null;
}

/** Loading until the first answer or failure, since the app retries failed queries without end */
const queryState = (query: { isLoading: boolean; error: unknown; failureReason: unknown }): QueryState => ({
  isLoading: query.isLoading && !query.failureReason,
  error: (query.error ?? query.failureReason ?? null) as Error | null,
});

/** Day filters that cover `days`: the list itself, or one `like` per year for long ranges */
function dayFilters(days: string[]): Record<string, string>[] {
  if (days.length <= MAX_LISTED_DAYS) return [{ day_start_date_in_values: days.join(',') }];
  const years = new Set(days.map(day => day.slice(0, 4)));
  return [...years].map(year => ({ day_start_date_like: `${year}%` }));
}

/** An entity's rows of the daily stake table summed per day, oldest first */
function toStakeDays(rows: FctValidatorStakeByEntityDaily[]): EntityStakeDay[] {
  const byDay = new Map<string, EntityStakeDay>();
  for (const row of rows) {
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
}

/** The network's latest day with validator counts; shares its query with the overview and the validators pages */
function useLatestDay(): { day?: string } & QueryState {
  const { currentNetwork } = useNetwork();
  const latest = useQuery({
    ...fctValidatorCountByCredentialTypeDailyServiceListOptions({
      query: { day_start_date_like: '20%', order_by: 'day_start_date desc', page_size: 3 },
    }),
    enabled: !!currentNetwork,
  });
  return { day: latest.data?.fct_validator_count_by_credential_type_daily?.[0]?.day_start_date, ...queryState(latest) };
}

export interface UseEntityLatestStakeResult {
  /** The network's latest day */
  day?: string;
  /** The entity's stake that day and its share of all active stake; undefined when it had none */
  latest?: EntityStakeDay & { share: number | null };
  /** Its stake that day per organisation of the other grouping, largest first */
  split: EntityStakeSplit[];
  isLoading: boolean;
  error: Error | null;
}

/**
 * An entity's or operator's active stake and validators on the network's latest day, in all, per credential type and
 * per organisation of the other grouping, and its share of all stake. Reads only that day, so the page can show it
 * before any history loads.
 */
export function useEntityLatestStake(entity: string, group: EntityGroup = 'entity'): UseEntityLatestStakeResult {
  const { currentNetwork } = useNetwork();
  const latestDay = useLatestDay();
  const day = latestDay.day;

  const stake = useQuery({
    queryKey: ['entities', 'entity-latest-stake', currentNetwork?.name, group, entity, day],
    queryFn: ({ signal }) =>
      fetchAllPages<FctValidatorStakeByEntityDaily>(
        fctValidatorStakeByEntityDailyServiceList,
        { query: { ...entityQuery(entity, group), day_start_date_eq: day, page_size: PAGE_SIZE } },
        'fct_validator_stake_by_entity_daily',
        signal
      ),
    enabled: !!currentNetwork && entity.length > 0 && !!day,
  });
  const totals = useQuery({
    ...fctValidatorCountByCredentialTypeDailyServiceListOptions({
      query: { day_start_date_eq: day ?? '', page_size: 10 },
    }),
    enabled: !!day,
  });

  const newest = useMemo(() => toStakeDays(stake.data ?? [])[0], [stake.data]);
  const split = useMemo(() => {
    const other = ENTITY_GROUP_COLUMNS[group === 'entity' ? 'operator' : 'entity'];
    const byId = new Map<string, EntityStakeSplit>();
    for (const row of stake.data ?? []) {
      const id = row[other] || 'unknown';
      const entry = byId.get(id) ?? { id, validators: 0, stakeEth: 0 };
      entry.validators += row.active_validator_count ?? 0;
      entry.stakeEth += (row.active_effective_balance ?? 0) / GWEI;
      byId.set(id, entry);
    }
    return [...byId.values()].filter(o => o.validators > 0).sort((a, b) => b.stakeEth - a.stakeEth);
  }, [stake.data, group]);
  const totalEth = (totals.data?.fct_validator_count_by_credential_type_daily ?? []).reduce(
    (sum, row) => sum + (row.active_effective_balance ?? 0) / GWEI,
    0
  );

  const states = [latestDay, queryState(stake), queryState(totals)];
  return {
    day,
    latest: newest && { ...newest, share: totalEth > 0 ? newest.stakeEth / totalEth : null },
    split,
    isLoading: states.some(state => state.isLoading),
    error: states.find(state => state.error)?.error ?? null,
  };
}

/** Days from `windowDays` before the latest day, or from `firstDay` for the whole range, to the latest day */
function windowOf(latest: string | undefined, windowDays: number | null, firstDay: string): string[] {
  if (!latest) return [];
  const first = windowDays === null ? firstDay : addDays(latest, -windowDays);
  return daysBack(first, latest, 1);
}

export interface UseEntityStakeDaysResult<T> {
  days: T[];
  isLoading: boolean;
  error: Error | null;
}

/**
 * An entity's active stake per credential type on each day of the window, or since Electra for the whole range, and on
 * Electra's day, which compounding progress starts from.
 */
export function useEntityCompoundingDays(
  entity: string,
  windowDays: number | null,
  electraDay: string | undefined,
  group: EntityGroup = 'entity'
): UseEntityStakeDaysResult<EntityStakeDay> {
  const { currentNetwork } = useNetwork();
  const latestDay = useLatestDay();
  const firstDay = electraDay ?? (currentNetwork ? dayOf(currentNetwork.genesis_time) : '');
  const window = windowOf(latestDay.day, windowDays, firstDay).filter(day => day >= firstDay);
  const days = electraDay && !window.includes(electraDay) ? [electraDay, ...window] : window;
  const wanted = new Set(days);

  const stake = useQuery({
    queryKey: [
      'entities',
      'entity-compounding',
      currentNetwork?.name,
      group,
      entity,
      days[0],
      days.at(-1),
      days.length,
    ],
    queryFn: async ({ signal }) => {
      const chunks = await Promise.all(
        dayFilters(days).map(filter =>
          fetchAllPages<FctValidatorStakeByEntityDaily>(
            fctValidatorStakeByEntityDailyServiceList,
            { query: { ...filter, ...entityQuery(entity, group), page_size: PAGE_SIZE } },
            'fct_validator_stake_by_entity_daily',
            signal
          )
        )
      );
      return chunks.flat().filter(row => wanted.has(row.day_start_date ?? ''));
    },
    enabled: !!currentNetwork && entity.length > 0 && days.length > 0,
  });

  const stakeDays = useMemo(() => toStakeDays(stake.data ?? []), [stake.data]);
  const states = [latestDay, queryState(stake)];
  return {
    days: stakeDays,
    isLoading: states.some(state => state.isLoading),
    error: states.find(state => state.error)?.error ?? null,
  };
}

/** An entity's active stake and validators on each day of the window, or of its whole history, from one row per day */
export function useEntityStakeDays(
  entity: string,
  windowDays: number | null,
  group: EntityGroup = 'entity'
): UseEntityStakeDaysResult<EntityStakeTotal> {
  const { currentNetwork } = useNetwork();
  const latestDay = useLatestDay();
  const days = windowDays === null ? [] : windowOf(latestDay.day, windowDays, latestDay.day ?? '');
  const windowStart = days[0] ?? '';
  const dayFilter = windowDays === null ? { day_start_date_like: '20%' } : dayFilters(days)[0];

  const stake = useQuery({
    queryKey: ['entities', 'entity-stake-days', currentNetwork?.name, group, entity, windowDays, latestDay.day],
    queryFn: ({ signal }) =>
      fetchAllPages<FctValidatorStakeByLabelDaily>(
        fctValidatorStakeByLabelDailyServiceList,
        { query: { ...dayFilter, role_eq: ENTITY_GROUP_COLUMNS[group], label_eq: entity, page_size: PAGE_SIZE } },
        'fct_validator_stake_by_label_daily',
        signal
      ),
    enabled: !!currentNetwork && entity.length > 0 && !!latestDay.day,
  });

  const stakeDays = useMemo(
    () =>
      (stake.data ?? [])
        .filter(row => windowDays === null || (row.day_start_date ?? '') >= windowStart)
        .map(row => ({
          day: row.day_start_date ?? '',
          stakeEth: (row.active_effective_balance ?? 0) / GWEI,
          validators: row.active_validator_count ?? 0,
        }))
        .sort((a, b) => a.day.localeCompare(b.day)),
    [stake.data, windowDays, windowStart]
  );
  const states = [latestDay, queryState(stake)];
  return {
    days: stakeDays,
    isLoading: states.some(state => state.isLoading),
    error: states.find(state => state.error)?.error ?? null,
  };
}
