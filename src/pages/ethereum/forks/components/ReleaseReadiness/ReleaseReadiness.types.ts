import type { RequiredRelease, StakeCounted } from '@/pages/ethereum/forks/utils/required-releases';
import type { GroupedBy } from '@/pages/ethereum/forks/utils/stake-groups';

export interface ReleaseReadinessProps {
  release: RequiredRelease;
  /** When the change activates (unix seconds) */
  activatesAt: number;
  stake: StakeCounted;
  onStakeChange: (stake: StakeCounted) => void;
  /** Whether the squares are gathered by client or by operator */
  by: GroupedBy;
  onByChange: (by: GroupedBy) => void;
}
