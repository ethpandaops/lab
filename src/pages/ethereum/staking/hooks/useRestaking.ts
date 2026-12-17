import {
  dimEigenlayerOperatorServiceList,
  fctEigenlayerDailyServiceList,
  intEigenlayerSlashingEventServiceList,
} from '@/api/sdk.gen';
import type { DimEigenlayerOperator, FctEigenlayerDaily, IntEigenlayerSlashingEvent } from '@/api/types.gen';

import { useStakingList } from './useStakingList';

interface Restaking {
  /** Every day's totals, oldest first, including today's partial row */
  days: FctEigenlayerDaily[];
  operators: DimEigenlayerOperator[];
  /** Every OperatorSlashed event, one row per strategy */
  slashings: IntEigenlayerSlashingEvent[];
  isLoading: boolean;
  error: Error | null;
}

/**
 * EigenLayer's daily totals since launch, its operators and every operator slashing. The daily table holds one row a
 * day, so every range is cut from the one read.
 */
export function useRestaking(nowMs: number, enabled: boolean): Restaking {
  const days = useStakingList<FctEigenlayerDaily>(
    'fct_eigenlayer_daily',
    fctEigenlayerDailyServiceList,
    { day_start_date_ne: '', order_by: 'day_start_date' },
    nowMs,
    enabled
  );
  const operators = useStakingList<DimEigenlayerOperator>(
    'dim_eigenlayer_operator',
    dimEigenlayerOperatorServiceList,
    { operator_ne: '' },
    nowMs,
    enabled
  );
  const slashings = useStakingList<IntEigenlayerSlashingEvent>(
    'int_eigenlayer_slashing_event',
    intEigenlayerSlashingEventServiceList,
    { event_date_time_gte: 0, event_name_eq: 'operator_slashed', order_by: 'event_date_time' },
    nowMs,
    enabled
  );

  const all = [days, operators, slashings];
  return {
    days: days.data ?? [],
    operators: operators.data ?? [],
    slashings: slashings.data ?? [],
    isLoading: enabled && all.some(q => q.isLoading),
    error: all.find(q => q.error)?.error ?? null,
  };
}
