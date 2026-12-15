import type { CountRole, CountView } from '@/pages/ethereum/post-quantum/orbit/constants';
import type { RoleSummary } from '@/pages/ethereum/post-quantum/orbit/utils/core';
import type { HolderNames } from '@/pages/ethereum/post-quantum/orbit/hooks/useHolderNames';

export interface CountByProps {
  /** The latest day recorded, the day every number here is from */
  day: string;
  view: CountView;
  /** What counting today's core by each role says */
  roles: Record<CountRole, RoleSummary>;
  /** Holders it takes to pass ⅓, ½ and ⅔ as the page counts them now, splits included */
  selectedNeeded: Array<number | null>;
  /** Holders, as counted without splits, that splitting divides, largest first */
  splittable: string[];
  names: HolderNames;
  onChange: (view: CountView) => void;
}
