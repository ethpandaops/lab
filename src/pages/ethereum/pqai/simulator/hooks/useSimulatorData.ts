import { useMemo } from 'react';
import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import {
  fctValidatorConsolidationByEntityDailyServiceList,
  fctValidatorConsolidationDailyServiceList,
  fctValidatorExitByEntityDailyServiceList,
  fctValidatorOperationDailyServiceList,
  fctValidatorQueueByWithdrawalAddressDailyServiceList,
  fctValidatorStakeByEntityDailyServiceList,
  fctValidatorStakeByWithdrawalAddressDailyServiceList,
  fctValidatorTopNByAttributionDailyServiceList,
} from '@/api/sdk.gen';
import type {
  FctValidatorConsolidationByEntityDaily,
  FctValidatorConsolidationDaily,
  FctValidatorExitByEntityDaily,
  FctValidatorOperationDaily,
  FctValidatorQueueByWithdrawalAddressDaily,
  FctValidatorStakeByEntityDaily,
  FctValidatorStakeByWithdrawalAddressDaily,
  FctValidatorTopNByAttributionDaily,
} from '@/api/types.gen';
import { useNetwork } from '@/hooks/useNetwork';
import { useValidatorLabels } from '@/pages/ethereum/entities/hooks/useValidatorLabels';
import { PENCILED_IN_GLOAS } from '@/pages/ethereum/pqai/readiness/constants';
import { CORE_SIZES } from '@/pages/ethereum/pqai/orbit/constants';
import { PACE_WINDOW_DAYS } from '@/pages/ethereum/pqai/simulator/constants';
import { simulationInput, type SimulationInput } from '@/pages/ethereum/pqai/simulator/utils/simulation';
import { stakeToday, type TodayRows } from '@/pages/ethereum/pqai/simulator/utils/today';
import { epochToTimestamp } from '@/utils';
import { fetchAllPages } from '@/utils/api-pagination';
import { daysBefore } from '@/pages/ethereum/pqai/orbit/utils/core';
import { completeUtcDays, currentUtcDate, toUtcDate } from '@/utils/time';

const GWEI = 1e9;
const DAY_MS = 86_400_000;
/** Tries for the tables the page can do without, before it goes on without them */
const OPTIONAL_RETRIES = 2;

type Fetch = Parameters<typeof fetchAllPages>[0];

export interface SimulatorData {
  /** The day the validators are from */
  day: string | null;
  input: SimulationInput | null;
  /** What the day's own core and stake are worked out from */
  today: TodayRows | null;
  /** The day Glamsterdam activates, and whether the network has only penciled it in */
  glamsterdam: { day: string; expected: boolean };
  /** Whether the input has the validator queues and exits. Without them, queued stake stays where it is */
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
 * the pace stake moved at over the month before, and the core on the day. A day that isn't recorded, or isn't over yet,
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
  const month = useMemo(
    () => (day === null ? '' : completeUtcDays(PACE_WINDOW_DAYS, Date.parse(`${day}T00:00:00Z`) + DAY_MS).join(',')),
    [day]
  );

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
    'fct_validator_consolidation_by_entity_daily',
    fctValidatorConsolidationByEntityDailyServiceList,
    day,
    { day_start_date_in_values: month }
  );
  const requests = useDayRows<FctValidatorConsolidationDaily>(
    'fct_validator_consolidation_daily',
    fctValidatorConsolidationDailyServiceList,
    day,
    { day_start_date_in_values: month }
  );
  const deposits = useDayRows<FctValidatorOperationDaily>(
    'fct_validator_operation_daily',
    fctValidatorOperationDailyServiceList,
    day,
    { day_start_date_in_values: month, operation_in_values: 'deposit,top_up' }
  );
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
  const exits = useDayRows<FctValidatorExitByEntityDaily>(
    'fct_validator_exit_by_entity_daily',
    fctValidatorExitByEntityDailyServiceList,
    day,
    { day_start_date_in_values: month },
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

  const optionalPending = queues.isLoading || exits.isLoading;
  const withQueues = !!queues.data?.length && !!exits.data?.length;
  const input = useMemo(() => {
    if (!addresses.data?.length || !entities.data || !consolidations.data || !requests.data || !deposits.data) {
      return null;
    }
    if (optionalPending || !kinds) return null;
    const perDay = (gwei: number[]): number => gwei.reduce((sum, v) => sum + v, 0) / GWEI / PACE_WINDOW_DAYS;
    return simulationInput({
      kinds,
      addresses: addresses.data,
      entities: entities.data,
      queues: withQueues ? (queues.data ?? []) : [],
      consolidations: consolidations.data,
      requestedPerDay: perDay(requests.data.map(r => r.queued_effective_balance ?? 0)),
      depositedPerDay: perDay(deposits.data.map(d => d.amount ?? 0)),
      exitedPerDay: withQueues
        ? perDay(
            (exits.data ?? []).map(
              e => (e.voluntary_exit_effective_balance ?? 0) + (e.exit_request_effective_balance ?? 0)
            )
          )
        : 0,
    });
  }, [
    addresses.data,
    entities.data,
    consolidations.data,
    requests.data,
    deposits.data,
    queues.data,
    exits.data,
    kinds,
    optionalPending,
    withQueues,
  ]);

  const required = [latest, addresses, entities, consolidations, requests, deposits, cores];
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
    today,
    glamsterdam,
    withQueues,
    supported,
    isLoading:
      !network || (supported && !error && (optionalPending || [...required, ...labels].some(q => q.isLoading))),
    error,
    refetch: () => [...required, queues, exits].filter(q => q.error ?? q.failureReason).forEach(q => void q.refetch()),
  };
}
