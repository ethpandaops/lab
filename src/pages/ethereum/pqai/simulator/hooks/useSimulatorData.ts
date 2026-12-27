import { useMemo } from 'react';
import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import {
  adminCbtIncrementalServiceList,
  fctValidatorConsolidationByEntityDailyServiceList,
  fctValidatorConsolidationUptakeByEntityDailyServiceList,
  fctValidatorQueueByWithdrawalAddressDailyServiceList,
  fctValidatorStakeByEntityDailyServiceList,
  fctValidatorStakeByWithdrawalAddressDailyServiceList,
  fctValidatorStakeMovementDailyServiceList,
  fctValidatorTopNByAttributionDailyServiceList,
} from '@/api/sdk.gen';
import type {
  AdminCbtIncremental,
  FctValidatorConsolidationByEntityDaily,
  FctValidatorConsolidationUptakeByEntityDaily,
  FctValidatorQueueByWithdrawalAddressDaily,
  FctValidatorStakeByEntityDaily,
  FctValidatorStakeByWithdrawalAddressDaily,
  FctValidatorStakeMovementDaily,
  FctValidatorTopNByAttributionDaily,
} from '@/api/types.gen';
import { useNetwork } from '@/hooks/useNetwork';
import { useValidatorLabels } from '@/pages/ethereum/entities/hooks/useValidatorLabels';
import { PENCILED_IN_GLOAS } from '@/pages/ethereum/pqai/readiness/constants';
import { CORE_SIZES } from '@/pages/ethereum/pqai/orbit/constants';
import { historyDays, processedThrough, recordedThrough } from '@/pages/ethereum/pqai/simulator/utils/history';
import { STRETCH_DAYS } from '@/pages/ethereum/pqai/simulator/utils/merging';
import { SMALLEST_STAKER_ETH } from '@/pages/ethereum/pqai/simulator/utils/simulation';
import { inputOn, type UnsizedInput } from '@/pages/ethereum/pqai/simulator/utils/tables';
import { stakeToday, type TodayRows } from '@/pages/ethereum/pqai/simulator/utils/today';
import { epochToTimestamp } from '@/utils';
import { fetchAllPages } from '@/utils/api-pagination';
import { daysBefore } from '@/pages/ethereum/pqai/orbit/utils/core';
import { currentUtcDate, toUtcDate } from '@/utils/time';

const GWEI = 1e9;
const CONSOLIDATIONS = 'fct_validator_consolidation_by_entity_daily';
/** Days of what stakers could merge in one request, few enough for a page */
const UPTAKE_DAYS = 30;
/** Tries for the tables the page can do without, before it goes on without them */
const OPTIONAL_RETRIES = 2;

type Fetch = Parameters<typeof fetchAllPages>[0];

export interface SimulatorData {
  /** The day the validators are from */
  day: string | null;
  input: UnsizedInput | null;
  /** What the day's own core and stake are worked out from */
  today: TodayRows | null;
  /** The day Glamsterdam activates, and whether the network has only penciled it in */
  glamsterdam: { day: string; expected: boolean };
  /** The last day up to `day` that what stakers did is recorded for, or null when none of it is */
  through: string | null;
  /** The last day that what stakers merged is recorded for, or null when none of it is */
  mergedThrough: string | null;
  /** Whether what stakers merged isn't recorded up to `day`, so there is no input */
  mergesLate: boolean;
  /** Whether the input has the validator queues. Without them, queued stake stays where it is */
  withQueues: boolean;
  /** Whether the network is one the page covers */
  supported: boolean;
  isLoading: boolean;
  error: Error | null;
  refetch: () => void;
}

/** Every row of `table` matching `query`, once `day` is known */
function useDayRows<T>(
  table: string,
  fetch: Fetch,
  day: string | null,
  query: Record<string, unknown>,
  optional = false
): UseQueryResult<T[]> {
  return useQuery({
    queryKey: ['pq-simulator', table, day],
    queryFn: ({ signal }) => fetchAllPages<T>(fetch, { query: { ...query, page_size: 10_000 } }, table, signal),
    enabled: day !== null,
    ...(optional && { retry: OPTIONAL_RETRIES }),
  });
}

/**
 * The validators on `asked`, or on the latest complete day recorded by withdrawal address, with the queues they wait in,
 * what stakers did in the time before, and the core on the day. A day that isn't recorded, or isn't over yet,
 * gives the latest one instead.
 */
export function useSimulatorData(asked: string | null): SimulatorData {
  const { currentNetwork } = useNetwork();
  const network = currentNetwork?.name;
  const supported = network === 'mainnet';

  const latest = useQuery({
    queryKey: ['pq-simulator', 'day', network, asked],
    queryFn: async ({ signal }) => {
      const newest = async (
        days: { day_start_date_eq: string } | { day_start_date_ne: string }
      ): Promise<string | null> => {
        const { data } = await fctValidatorStakeByWithdrawalAddressDailyServiceList({
          query: { ...days, validator_count_gt: 0, order_by: 'day_start_date desc', page_size: 1 },
          signal,
          throwOnError: true,
        });
        return data.fct_validator_stake_by_withdrawal_address_daily?.[0]?.day_start_date ?? null;
      };
      const today = currentUtcDate();
      const recorded = asked && asked < today ? await newest({ day_start_date_eq: asked }) : null;
      return recorded ?? newest({ day_start_date_ne: today });
    },
    enabled: supported,
  });
  const day = supported ? (latest.data ?? null) : null;
  // What stakers did in the past doesn't depend on the day, so it's asked for along with it
  const uptake = useQuery({
    queryKey: ['pq-simulator', 'uptake', network],
    queryFn: async ({ signal }) => {
      const days = historyDays(daysBefore(currentUtcDate(), STRETCH_DAYS));
      const parts = Array.from({ length: Math.ceil(days.length / UPTAKE_DAYS) }, (_, i) =>
        fetchAllPages<FctValidatorConsolidationUptakeByEntityDaily>(
          fctValidatorConsolidationUptakeByEntityDailyServiceList,
          {
            query: {
              day_start_date_in_values: days.slice(i * UPTAKE_DAYS, (i + 1) * UPTAKE_DAYS).join(','),
              consolidatable_effective_balance_gte: SMALLEST_STAKER_ETH * GWEI,
              page_size: 10_000,
            },
          },
          'fct_validator_consolidation_uptake_by_entity_daily',
          signal
        )
      );
      return (await Promise.all(parts)).flat();
    },
    enabled: supported,
  });
  const movement = useQuery({
    queryKey: ['pq-simulator', 'movement', network],
    queryFn: ({ signal }) =>
      fetchAllPages<FctValidatorStakeMovementDaily>(
        fctValidatorStakeMovementDailyServiceList,
        { query: { day_start_date_ne: currentUtcDate(), page_size: 10_000 } },
        'fct_validator_stake_movement_daily',
        signal
      ),
    enabled: supported,
  });

  const addresses = useDayRows<FctValidatorStakeByWithdrawalAddressDaily>(
    'fct_validator_stake_by_withdrawal_address_daily',
    fctValidatorStakeByWithdrawalAddressDailyServiceList,
    day,
    { day_start_date_eq: day, validator_count_gt: 0 }
  );
  const entities = useDayRows<FctValidatorStakeByEntityDaily>(
    'fct_validator_stake_by_entity_daily',
    fctValidatorStakeByEntityDailyServiceList,
    day,
    { day_start_date_eq: day }
  );
  const consolidations = useDayRows<FctValidatorConsolidationByEntityDaily>(
    CONSOLIDATIONS,
    fctValidatorConsolidationByEntityDailyServiceList,
    day,
    { day_start_date_ne: currentUtcDate(), consolidated_effective_balance_gt: 0 }
  );
  const processed = useDayRows<AdminCbtIncremental>('admin_cbt_incremental', adminCbtIncrementalServiceList, day, {
    database_eq: network,
    table_eq: CONSOLIDATIONS,
  });
  const cores = useDayRows<FctValidatorTopNByAttributionDaily>(
    'fct_validator_top_n_by_attribution_daily',
    fctValidatorTopNByAttributionDailyServiceList,
    day,
    {
      day_start_date_in_values: day === null ? '' : `${daysBefore(day, 1)},${day}`,
      top_n_in_values: CORE_SIZES.join(','),
      validator_count_gt: 0,
    }
  );
  const queues = useDayRows<FctValidatorQueueByWithdrawalAddressDaily>(
    'fct_validator_queue_by_withdrawal_address_daily',
    fctValidatorQueueByWithdrawalAddressDailyServiceList,
    day,
    { day_start_date_eq: day },
    true
  );

  const organisations = useValidatorLabels('organisation');
  const products = useValidatorLabels('allocator');
  const labels = [organisations, products];
  const kinds = useMemo(
    () =>
      organisations.labels.size > 0 && products.labels.size > 0
        ? { organisation: organisations.labels, allocator: products.labels }
        : null,
    [organisations.labels, products.labels]
  );

  const withQueues = !!queues.data?.length;
  const history = useMemo(
    () =>
      uptake.data && movement.data && consolidations.data
        ? { uptake: uptake.data, movement: movement.data, consolidations: consolidations.data }
        : null,
    [uptake.data, movement.data, consolidations.data]
  );
  const through = useMemo(() => (day && history ? recordedThrough(day, history) : null), [day, history]);
  const mergedThrough = useMemo(() => processedThrough(processed.data ?? []), [processed.data]);
  const mergesLate = day !== null && !!processed.data && (mergedThrough === null || mergedThrough < day);
  const input = useMemo(() => {
    if (!day || !addresses.data?.length || !entities.data || !history || queues.isLoading || !kinds) return null;
    if (!processed.data || mergesLate) return null;
    return inputOn(day, {
      ...history,
      kinds,
      addresses: addresses.data,
      entities: entities.data,
      queues: queues.data ?? [],
    });
  }, [day, addresses.data, entities.data, history, queues.data, queues.isLoading, kinds, processed.data, mergesLate]);

  const past = [uptake, movement, consolidations, processed];
  const required = [latest, addresses, entities, cores, ...past];
  const today = useMemo((): TodayRows | null => {
    if (!addresses.data || !entities.data || !cores.data?.length || !kinds) return null;
    return {
      cores: cores.data,
      addresses: addresses.data,
      stake: stakeToday(addresses.data, entities.data, kinds),
      validators: entities.data.reduce((sum, row) => sum + (row.active_validator_count ?? 0), 0),
      kinds,
    };
  }, [addresses.data, entities.data, cores.data, kinds]);
  const error = [...required.map(q => q.error ?? q.failureReason), ...labels.map(l => l.error)].find(Boolean) ?? null;
  const scheduled = currentNetwork?.forks?.consensus?.gloas?.epoch;
  const gloas = scheduled ?? PENCILED_IN_GLOAS[network ?? ''];
  const genesisTime = currentNetwork?.genesis_time;
  const glamsterdam = useMemo(
    () => ({
      day: genesisTime !== undefined && gloas !== undefined ? toUtcDate(epochToTimestamp(gloas, genesisTime)) : '',
      expected: scheduled === undefined,
    }),
    [genesisTime, gloas, scheduled]
  );

  return {
    day,
    input,
    through,
    mergedThrough,
    mergesLate,
    today,
    glamsterdam,
    withQueues,
    supported,
    isLoading:
      !network ||
      (supported &&
        !error &&
        ([...required, queues, ...labels].some(q => q.isLoading) ||
          ((through === null || mergesLate) && past.some(q => q.isFetching)))),
    error,
    refetch: () => {
      const failed = [...required, queues].filter(q => q.error ?? q.failureReason);
      for (const q of failed.length > 0 ? failed : past) void q.refetch();
    },
  };
}
