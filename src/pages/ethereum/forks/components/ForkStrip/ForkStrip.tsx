import type { JSX } from 'react';
import { Link } from '@tanstack/react-router';
import clsx from 'clsx';
import { formatLiveFor, type NetworkChange } from '@/pages/ethereum/forks/utils/fork-timeline';
import { formatTimestamp } from '@/utils/time';

/** The smallest share of the strip that has room for a name and a date, and on a phone for a year */
const LABELLED_SHARE = 0.07;
const PHONE_LABELLED_SHARE = 0.1;

/**
 * The forks side by side from the first to the last, each as wide as the time it was live. One too short to see keeps
 * room for its picture. Renders nothing when there is only one to show.
 */
export function ForkStrip({ changes }: { changes: NetworkChange[] }): JSX.Element | null {
  const shown = changes.filter(change => change.liveFor > 0);
  if (shown.length < 2) return null;
  const total = shown.reduce((sum, change) => sum + change.liveFor, 0);
  return (
    <ol aria-label="How long each fork was live" className="flex gap-0.5">
      {shown.map(({ id, name, slug, picture: Picture, at = 0, liveFor, standing }) => {
        const share = liveFor / total;
        const isLabelled = share >= LABELLED_SHARE;
        const label = `${name}: live for ${formatLiveFor(liveFor)}`;
        const className = clsx(
          'flex h-12 flex-col items-center justify-center rounded-xs transition-colors xl:h-16',
          standing === 'live' ? 'bg-success-20' : 'bg-foreground-7',
          slug && (standing === 'live' ? 'hover:bg-success-30' : 'hover:bg-foreground-12')
        );
        const content = (
          <>
            <span className="flex size-6 items-center justify-center text-xl/6">
              {typeof Picture === 'string' ? Picture : <Picture className="size-5 text-foreground-70" />}
            </span>
            {isLabelled && <span className="text-xs/5 font-medium text-foreground max-xl:hidden">{name}</span>}
          </>
        );
        return (
          <li key={id} className="min-w-6 basis-0 sm:min-w-9" style={{ flexGrow: Math.max(share, 0.001) }}>
            {slug ? (
              <Link to="/ethereum/forks/$fork" params={{ fork: slug }} aria-label={label} className={className}>
                {content}
              </Link>
            ) : (
              <div role="img" aria-label={label} className={className}>
                {content}
              </div>
            )}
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
