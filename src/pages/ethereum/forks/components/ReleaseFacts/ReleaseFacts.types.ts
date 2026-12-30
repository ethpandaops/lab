import type { RequiredRelease } from '@/pages/ethereum/forks/utils/required-releases';

export type ReleaseFactsProps = Pick<RequiredRelease, 'facts' | 'timeline'>;
