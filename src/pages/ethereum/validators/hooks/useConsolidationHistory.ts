import { useMemo } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';

import {
  fctValidatorConsolidationDailyServiceListOptions,
  fctValidatorOperationDailyServiceListOptions,
  fctValidatorQueueDailyServiceListOptions,
} from '@/api/@tanstack/react-query.gen';
import { currentUtcDate } from '@/utils/time';

const GWEI = 1e9;

export interface ConsolidationDay {
  day: string;
  /** Last epoch of the day that was read */
  epoch: number;
  /** Consolidations that joined the pending queue during the day */
  queued: number;
  /** Their sources' effective balance in ETH: the consolidation churn they used */
  queuedEth: number;
  /** Consolidations whose balance moved during the day */
  processed: number;
  processedEth: number;
  /** Median and longest epochs from joining the queue to the source's exit; null when none joined */
  waitEpochsP50: number | null;
  waitEpochsMax: number | null;
  /** Pending consolidation queue at the day's last epoch */
  pending: number | null;
  pendingEth: number | null;
  /** Validators that switched to compounding credentials in place */
  switches: number | null;
}

/**
 * Consolidations per complete UTC day from `fromEpoch` on, oldest first: what joined and left the pending queue, how
 * long the churn made it wait, the queue at day end and switches to compounding. Keeps the previous range's days on
 * screen while the next loads.
 */
export function useConsolidationHistory(fromEpoch: number | undefined): {
  days: ConsolidationDay[];
  isLoading: boolean;
  error: Error | null;
} {
  const range = {
    day_start_date_ne: currentUtcDate(),
    epoch_gte: fromEpoch,
    order_by: 'day_start_date',
    page_size: 10_000,
  };
  const enabled = fromEpoch !== undefined;
  const consolidations = useQuery({
    ...fctValidatorConsolidationDailyServiceListOptions({ query: range }),
    enabled,
    placeholderData: keepPreviousData,
  });
  const queues = useQuery({
    ...fctValidatorQueueDailyServiceListOptions({ query: range }),
    enabled,
    placeholderData: keepPreviousData,
  });
  const switches = useQuery({
    ...fctValidatorOperationDailyServiceListOptions({
      query: {
        day_start_date_ne: currentUtcDate(),
        operation_eq: 'switch_to_compounding',
        order_by: 'day_start_date',
        page_size: 10_000,
      },
    }),
    enabled,
    placeholderData: keepPreviousData,
  });

  const days = useMemo(() => {
    const queueByDay = new Map(
      (queues.data?.fct_validator_queue_daily ?? []).map(q => [q.day_start_date ?? '', q] as const)
    );
    const switchesByDay = new Map(
      (switches.data?.fct_validator_operation_daily ?? []).map(o => [o.day_start_date ?? '', o.operation_count ?? 0])
    );
    return (consolidations.data?.fct_validator_consolidation_daily ?? []).map(row => {
      const day = row.day_start_date ?? '';
      const queue = queueByDay.get(day);
      return {
        day,
        epoch: row.epoch ?? 0,
        queued: row.queued_count ?? 0,
        queuedEth: (row.queued_effective_balance ?? 0) / GWEI,
        processed: row.processed_count ?? 0,
        processedEth: (row.processed_effective_balance ?? 0) / GWEI,
        waitEpochsP50: row.churn_wait_epochs_p50 ?? null,
        waitEpochsMax: row.churn_wait_epochs_max ?? null,
        pending: queue ? (queue.pending_consolidation_count ?? 0) : null,
        pendingEth: queue ? (queue.pending_consolidation_source_effective_balance ?? 0) / GWEI : null,
        switches: switchesByDay.get(day) ?? null,
      } satisfies ConsolidationDay;
    });
  }, [consolidations.data, queues.data, switches.data]);

  const all = [consolidations, queues, switches];
  return {
    days,
    isLoading: all.some(q => q.isLoading),
    error: (all.find(q => q.error)?.error ?? null) as Error | null,
  };
}
