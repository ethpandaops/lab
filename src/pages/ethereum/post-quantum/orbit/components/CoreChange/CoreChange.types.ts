import type { OrbitRange } from '@/pages/ethereum/post-quantum/orbit/constants';
import type { HolderNames } from '@/pages/ethereum/post-quantum/orbit/hooks/useHolderNames';
import type { CoreDay } from '@/pages/ethereum/post-quantum/orbit/utils/core';

export interface CoreChangeProps {
  /** The range's days, oldest first */
  days: CoreDay[];
  coreSize: number;
  /** Whether a new range is loading, so the chart still shows the previous one */
  refreshing: boolean;
  /** Display names of the holders, as the page counts them, for the marked steps */
  names: HolderNames;
  range: OrbitRange;
  onRangeChange: (range: OrbitRange) => void;
}
