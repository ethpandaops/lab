import {
  fctStakingProtocolFlowDailyServiceList,
  fctStakingProtocolRateDailyServiceList,
  fctStakingProtocolWithdrawalQueueDailyServiceList,
} from '@/api/sdk.gen';
import type {
  FctStakingProtocolFlowDaily,
  FctStakingProtocolRateDaily,
  FctStakingProtocolWithdrawalQueueDaily,
} from '@/api/types.gen';
import type { StakingRange } from '@/pages/ethereum/staking/constants';
import { rangeFilter } from '@/pages/ethereum/staking/utils/staking';

import { useStakingList } from './useStakingList';

export interface StakingDays {
  rates: FctStakingProtocolRateDaily[];
  flows: FctStakingProtocolFlowDaily[];
  queues: FctStakingProtocolWithdrawalQueueDaily[];
  isLoading: boolean;
  /** The rows are the previous range's while the new range loads */
  isPlaceholderData: boolean;
  error: Error | null;
}

/**
 * Exchange rates, flows and withdrawal queues per day for every protocol or the one given: the range's days, the week
 * before them for trailing sums and the 30-day net flow, and today's row. Keeps the previous range's rows on screen
 * while the next loads.
 */
export function useStakingDays(range: StakingRange, nowMs: number, enabled: boolean, protocol?: string): StakingDays {
  const query = {
    ...rangeFilter(range, nowMs),
    ...(protocol ? { protocol_eq: protocol } : {}),
    order_by: 'day_start_date',
  };
  const rates = useStakingList<FctStakingProtocolRateDaily>(
    'fct_staking_protocol_rate_daily',
    fctStakingProtocolRateDailyServiceList,
    query,
    nowMs,
    enabled,
    true
  );
  const flows = useStakingList<FctStakingProtocolFlowDaily>(
    'fct_staking_protocol_flow_daily',
    fctStakingProtocolFlowDailyServiceList,
    query,
    nowMs,
    enabled,
    true
  );
  const queues = useStakingList<FctStakingProtocolWithdrawalQueueDaily>(
    'fct_staking_protocol_withdrawal_queue_daily',
    fctStakingProtocolWithdrawalQueueDailyServiceList,
    query,
    nowMs,
    enabled,
    true
  );

  const all = [rates, flows, queues];
  return {
    rates: rates.data ?? [],
    flows: flows.data ?? [],
    queues: queues.data ?? [],
    isLoading: all.some(q => q.isLoading),
    isPlaceholderData: all.some(q => q.isPlaceholderData),
    error: all.find(q => q.error)?.error ?? null,
  };
}
