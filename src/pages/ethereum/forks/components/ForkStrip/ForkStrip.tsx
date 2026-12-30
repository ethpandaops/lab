import type { JSX } from 'react';
import { Link } from '@tanstack/react-router';
import clsx from 'clsx';
import { formatLiveFor, type ForkChange } from '@/pages/ethereum/forks/utils/fork-timeline';
import { getForkSlug, getUpgradeName } from '@/utils/forks';
import { formatTimestamp } from '@/utils/time';

/** The smallest share of the strip that has room for a name and a date, and on a phone for a year */
const LABELLED_SHARE = 0.07;
const PHONE_LABELLED_SHARE = 0.09;

/**
 * The forks side by side from the first to the last, each as wide as the time it was live. One too short to see keeps
 * room for its picture. Renders nothing when there is only one to show.
 */
export function ForkStrip({ changes }: { changes: ForkChange[] }): JSX.Element | null {
  const shown = changes.filter(change => change.liveFor > 0 || change.isUpcoming);
  if (shown.length < 2) return null;
  const total = shown.reduce((sum, change) => sum + change.liveFor, 0);
  return (
    <ol aria-label="How long each fork was live" className="flex gap-0.5">
      {shown.map(({ fork, at, liveFor, isLive, isUpcoming }) => {
        const share = total > 0 ? liveFor / total : 0;
        const isLabelled = share >= LABELLED_SHARE;
        const name = getUpgradeName(fork);
        return (
          <li key={fork.name} className="min-w-6 basis-0 sm:min-w-9" style={{ flexGrow: Math.max(share, 0.001) }}>
            <Link
              to="/ethereum/forks/$fork"
              params={{ fork: getForkSlug(fork) }}
              aria-label={isUpcoming ? `${name}: upcoming` : `${name}: live for ${formatLiveFor(liveFor)}`}
              className={clsx(
                'flex h-12 flex-col items-center justify-center rounded-xs transition-colors xl:h-16',
                isLive
                  ? 'bg-success-20 hover:bg-success-30'
                  : isUpcoming
                    ? 'border border-dashed border-foreground-25 hover:bg-foreground-5'
                    : 'bg-foreground-7 hover:bg-foreground-12'
              )}
            >
              <span className="text-xl/6">{fork.emoji}</span>
              {isLabelled && <span className="text-xs/5 font-medium text-foreground max-xl:hidden">{name}</span>}
            </Link>
            {isLabelled && (
              <div
                className={clsx(
                  'mt-1 text-xs/5 whitespace-nowrap text-foreground-70 tabular-nums',
                  share < PHONE_LABELLED_SHARE && 'max-sm:hidden'
                )}
              >
                <span className="max-xl:hidden">{formatTimestamp(at, { month: 'short' })} </span>
                {formatTimestamp(at, { year: 'numeric' })}
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
}
