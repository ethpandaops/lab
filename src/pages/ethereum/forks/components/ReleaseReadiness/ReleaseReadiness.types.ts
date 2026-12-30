import type { RequiredRelease, StakeCounted } from '@/pages/ethereum/forks/utils/required-releases';

/** What the shares count: blocks by the version they show, or nodes seen on the network */
export type ReadinessView = 'blocks' | 'nodes';

export interface ReleaseReadinessProps {
  release: RequiredRelease;
  /** When the change activates (unix seconds) */
  activatesAt: number;
  view: ReadinessView;
  stake: StakeCounted;
  onChange: (view: ReadinessView, stake: StakeCounted) => void;
}
