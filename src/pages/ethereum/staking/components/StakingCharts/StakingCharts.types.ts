import type { FctStakingProtocolRateDaily, FctStakingProtocolRateUpdate } from '@/api/types.gen';
import type { FlowDay, QueueDay } from '@/pages/ethereum/staking/utils/staking';

export interface AprChartProps {
  /** One line per protocol */
  lines: Array<{ id: string; name: string; days: FctStakingProtocolRateDaily[] }>;
  /** Rate updates of the one protocol shown, drawn as dots */
  updates?: FctStakingProtocolRateUpdate[];
  height: number;
}

export interface NetFlowChartProps {
  protocols: Array<{ id: string; name: string; days: FlowDay[] }>;
  /** Plot each day's trailing sum instead of the day alone */
  trailing: boolean;
  /** First day to plot; earlier days only feed the trailing sums */
  from: string;
  height: number;
}

export interface FlowsChartProps {
  days: FlowDay[];
  height: number;
}

export interface QueueChartProps {
  days: QueueDay[];
  /** Token the amounts are in, e.g. stETH */
  token: string;
  height: number;
}
