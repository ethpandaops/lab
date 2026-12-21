import type { HolderNames } from '@/pages/ethereum/post-quantum/orbit/hooks/useHolderNames';
import type { RankedEntity } from '@/pages/ethereum/post-quantum/orbit/utils/core';

export interface CoreTableProps {
  /** Every entity in the core, largest first */
  entities: RankedEntity[];
  networkEth: number;
  coreEth: number;
  /** Each entity's seats on the day the change counts from; absent when it held none */
  seatsBefore: Map<string, number>;
  /** The range the change covers, "over 30 days" or "since Electra" */
  changeLabel: string;
  /** Display names and pages of the holders, as the page counts them */
  names: HolderNames;
}
