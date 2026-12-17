import type { FctBridgeContractChange, FctBridgeEscrowBalanceDaily } from '@/api/types.gen';
import type { BridgeChain } from '@/pages/ethereum/bridges/constants';

export interface EthHeldChartProps {
  escrow: FctBridgeEscrowBalanceDaily[];
  changes: FctBridgeContractChange[];
  /** UTC days the chart covers, oldest first */
  days: string[];
  /** Chains to draw, in order */
  chains: readonly BridgeChain[];
}
