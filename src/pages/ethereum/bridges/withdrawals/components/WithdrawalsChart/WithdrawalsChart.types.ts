import type { FctBridgeWithdrawalDaily } from '@/api/types.gen';
import type { BridgeChain } from '@/pages/ethereum/bridges/constants';

export interface WithdrawalsChartProps {
  /** Daily rows of the picked chains, or of every chain */
  rows: FctBridgeWithdrawalDaily[];
  /** UTC days the chart covers, oldest first */
  days: string[];
  /**
   * The chains picked in the filter, unset for every chain. One chain shows its proven and paid out withdrawals; more
   * compare each chain's paid out ones.
   */
  chains?: readonly BridgeChain[];
}
