import type { CoreSize, HolderView, PaceWindow } from '@/pages/ethereum/post-quantum/orbit/constants';
import type { HolderNames } from '@/pages/ethereum/post-quantum/orbit/hooks/useHolderNames';
import type { CoreDay } from '@/pages/ethereum/post-quantum/orbit/utils/core';
import type { CoreSpan } from '@/pages/ethereum/post-quantum/orbit/utils/proposals';

export interface ProposalsProps {
  view: HolderView;
  /** Display names and pages of the holders, as the page counts them */
  names: HolderNames;
  /** Each core size on the pace window's first and last day; the charted size always, the others once loaded */
  spans: Partial<Record<CoreSize, CoreSpan>>;
  /** The charted core on the latest day: the holders the exit picker offers and the day a fork date counts from */
  today: CoreDay;
  /** Whether more days are loading for a new pace window, so the pace on screen is the previous one */
  refreshing: boolean;
  /** Whether the other core sizes are still loading */
  sizesLoading: boolean;
  sizesError: Error | null;
  /** First epoch of the pace window, which the 0x02 pace is measured from */
  paceStartEpoch: number | null;
  /** Window a later fork date's pace is measured over */
  pace: PaceWindow;
  onPaceChange: (pace: PaceWindow) => void;
  /** Holders it takes to pass ⅓, ½ and ⅔ of today's stake with every validator voting */
  currentRules: Array<number | null> | null;
  /** The day PQ-Orbit forks, or null for the latest day recorded */
  forkDate: string | null;
  onForkDateChange: (forkDate: string | null) => void;
  /** Each named entity's colour, shared by every chart on the page */
  colors: Map<string, string>;
  /** Colours an entity new to these bars may take */
  palette: readonly string[];
  /** Organisations in today's core, largest first, which the largest-three proposal merges */
  organisations: string[];
  /** The selected row's id, `${proposal}-${core size}` */
  selected: string;
  exits: string[];
  onExitsChange: (exits: string[]) => void;
}
