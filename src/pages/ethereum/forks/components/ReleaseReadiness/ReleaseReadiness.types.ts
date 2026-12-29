import type { RequiredRelease } from '@/pages/ethereum/forks/utils/required-releases';

export interface ReleaseReadinessProps {
  release: RequiredRelease;
  /** When the change activates (unix seconds) */
  activatesAt: number;
}
