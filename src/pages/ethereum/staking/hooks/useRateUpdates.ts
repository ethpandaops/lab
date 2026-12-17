import { fctStakingProtocolRateUpdateServiceList } from '@/api/sdk.gen';
import type { FctStakingProtocolRateUpdate } from '@/api/types.gen';
import { STAKING_RANGE_DAYS, type StakingRange } from '@/pages/ethereum/staking/constants';
import { daySeconds } from '@/pages/ethereum/staking/utils/staking';
import { completeUtcDays } from '@/utils/time';

import { useStakingList } from './useStakingList';

/** One protocol's exchange rate updates over the range, oldest first */
export function useRateUpdates(
  protocol: string,
  range: StakingRange,
  nowMs: number,
  enabled: boolean
): { updates: FctStakingProtocolRateUpdate[]; error: Error | null } {
  const days = STAKING_RANGE_DAYS[range];
  const from = days === null ? 0 : daySeconds(completeUtcDays(days, nowMs)[0] ?? '1970-01-01');
  const updates = useStakingList<FctStakingProtocolRateUpdate>(
    'fct_staking_protocol_rate_update',
    fctStakingProtocolRateUpdateServiceList,
    { event_date_time_gte: from, protocol_eq: protocol, order_by: 'event_date_time' },
    nowMs,
    enabled,
    true
  );
  return { updates: updates.data ?? [], error: updates.error };
}
