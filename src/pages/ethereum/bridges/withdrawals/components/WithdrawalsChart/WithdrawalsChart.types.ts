import type { FctBridgeWithdrawalDaily } from '@/api/types.gen';
import type { BridgeChain } from '@/pages/ethereum/bridges/constants';

export interface WithdrawalsChartProps {
  rows: FctBridgeWithdrawalDaily[];
  /** UTC days the chart covers, oldest first */
  days: string[];
  /** The chain picked in the filter; without one, the chart compares every chain's finalizations */
  chain?: BridgeChain;
  /** Chains to compare when no chain is picked */
  chains: readonly BridgeChain[];
}
