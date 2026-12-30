import type { RequiredRelease, StakeCounted } from '@/pages/ethereum/forks/utils/required-releases';

export interface ReleaseReadinessProps {
  release: RequiredRelease;
  /** When the change activates (unix seconds) */
  activatesAt: number;
  stake: StakeCounted;
  onStakeChange: (stake: StakeCounted) => void;
}
