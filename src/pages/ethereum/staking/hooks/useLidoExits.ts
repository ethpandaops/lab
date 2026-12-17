import {
  dimLidoNodeOperatorServiceList,
  fctLidoExitRequestDailyServiceList,
  fctLidoValidatorExitOrderByExitTimeServiceList,
} from '@/api/sdk.gen';
import type {
  DimLidoNodeOperator,
  FctLidoExitRequestDaily,
  FctLidoValidatorExitOrderByExitTime,
} from '@/api/types.gen';
import { lidoOperators, type LidoOperatorExits } from '@/pages/ethereum/staking/utils/lido-exits';
import { daySeconds } from '@/pages/ethereum/staking/utils/staking';
import { completeUtcDays } from '@/utils/time';

import { useStakingList } from './useStakingList';

/** Days the exit requests section covers */
export const LIDO_EXIT_DAYS = 30;

/**
 * Lido's exit requests over the last {@link LIDO_EXIT_DAYS} complete days per node operator: requests made, exits
 * started, and the median and longest time from the first request to the exit for exits in the window.
 */
export function useLidoExits(
  nowMs: number,
  enabled: boolean
): { operators: LidoOperatorExits[]; isLoading: boolean; error: Error | null } {
  const days = completeUtcDays(LIDO_EXIT_DAYS, nowMs);
  const from = daySeconds(days[0] ?? '');
  const to = daySeconds(days.at(-1) ?? '') + 86_400;

  const daily = useStakingList<FctLidoExitRequestDaily>(
    'fct_lido_exit_request_daily',
    fctLidoExitRequestDailyServiceList,
    { day_start_date_in_values: days.join(',') },
    nowMs,
    enabled
  );
  const exits = useStakingList<FctLidoValidatorExitOrderByExitTime>(
    'fct_lido_validator_exit_order_by_exit_time',
    fctLidoValidatorExitOrderByExitTimeServiceList,
    { exit_slot_start_date_time_gte: from, exit_slot_start_date_time_lt: to, status_eq: 'exited_after_request' },
    nowMs,
    enabled
  );
  const names = useStakingList<DimLidoNodeOperator>(
    'dim_lido_node_operator',
    dimLidoNodeOperatorServiceList,
    { staking_module_id_gte: 0 },
    nowMs,
    enabled
  );

  const all = [daily, exits, names];
  return {
    operators: lidoOperators(daily.data ?? [], exits.data ?? [], names.data ?? []),
    isLoading: all.some(q => q.isLoading),
    error: all.find(q => q.error)?.error ?? null,
  };
}
