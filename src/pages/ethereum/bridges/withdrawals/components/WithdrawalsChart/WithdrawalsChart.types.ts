import type { FctBridgeWithdrawalDaily } from '@/api/types.gen';
import type { BridgeChain } from '@/pages/ethereum/bridges/constants';

export interface WithdrawalsChartProps {
  /** Daily rows of the picked chain, or of every chain */
  rows: FctBridgeWithdrawalDaily[];
  /** UTC days the chart covers, oldest first */
  days: string[];
  /** The chain picked in the filter; without one, the chart compares every chain's completed withdrawals */
  chain?: BridgeChain;
}
