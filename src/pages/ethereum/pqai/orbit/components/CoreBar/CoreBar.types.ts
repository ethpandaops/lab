import type { CountView } from '@/pages/ethereum/pqai/orbit/constants';
import type { HolderNames } from '@/pages/ethereum/pqai/orbit/hooks/useHolderNames';
import type { Crossing, RankedEntity } from '@/pages/ethereum/pqai/orbit/utils/core';

export interface CoreBarProps {
  /** A second bar drawn above to compare with, such as today's core above a projected one */
  baseline?: { label: string; entities: RankedEntity[]; coreEth: number; projected?: boolean };
  /** Name of the main bar beside it, when there is a baseline */
  label?: string;
  /** Whether the main bar is a projection, which draws it outlined in dashes */
  projected?: boolean;
  /** Every entity in the core, largest first */
  entities: RankedEntity[];
  /** Each named entity's colour, shared by every chart on the page */
  colors: Map<string, string>;
  crossings: Crossing[];
  coreEth: number;
  networkEth: number;
  /** Holders it takes to pass ⅓, ½ and ⅔ of today's stake with every validator voting, or null while loading */
  currentRules: Array<number | null> | null;
  /** How the page counts holders, which adds a link to the simulator counting the same way */
  simulate?: CountView;
  /** Display names and pages of the holders, as the page counts them */
  names: HolderNames;
}

export interface BarProps {
  segments: Array<{ key: string; label: string; share: number; color: string }>;
  projected: boolean;
}
