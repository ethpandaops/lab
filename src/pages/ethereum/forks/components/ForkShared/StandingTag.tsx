import type { JSX } from 'react';
import clsx from 'clsx';
import type { ForkStanding } from '@/pages/ethereum/forks/utils/planned-forks';

const LABELS: Record<ForkStanding, string> = {
  live: 'Live',
  scheduled: 'Scheduled',
  target: 'Target',
  undated: 'No date',
};

/** Where a fork stands. Dashed while its date isn't agreed */
export function StandingTag({ standing }: { standing: ForkStanding }): JSX.Element {
  return (
    <span
      className={clsx(
        'rounded-xs px-1 text-2xs/4 outline -outline-offset-1',
        standing === 'live'
          ? 'bg-success-20 text-foreground outline-transparent'
          : standing === 'scheduled'
            ? 'bg-foreground-12 text-foreground outline-transparent'
            : 'outline-foreground-40 outline-dashed'
      )}
    >
      {LABELS[standing]}
    </span>
  );
}
