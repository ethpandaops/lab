import type { RequiredRelease, StakeCounted } from '@/pages/ethereum/forks/utils/required-releases';
import type { GroupedBy } from '@/pages/ethereum/forks/utils/stake-groups';

export interface ReleaseReadinessProps {
  release: RequiredRelease;
  /** When the change activates (unix seconds) */
  activatesAt: number;
  stake: StakeCounted;
  onStakeChange: (stake: StakeCounted) => void;
  /** What the reader gathers the squares by. Until they choose, by operator, or by client when operators can't load */
  by: GroupedBy | undefined;
  onByChange: (by: GroupedBy) => void;
}
