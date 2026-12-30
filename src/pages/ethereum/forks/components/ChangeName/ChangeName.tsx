import type { JSX } from 'react';
import { Link } from '@tanstack/react-router';
import clsx from 'clsx';
import { ArrowTrendingUpIcon } from '@heroicons/react/24/outline';
import type { NetworkChange } from '@/pages/ethereum/forks/utils/fork-timeline';
import { getForkSlug, getUpgradeName } from '@/utils/forks';

/** The picture that stands for a change: a fork's animal, or an icon */
export function ChangeIcon({ change, size }: { change: NetworkChange; size: 'md' | 'lg' }): JSX.Element {
  const Icon = change.kind === 'release' ? change.release.icon : ArrowTrendingUpIcon;
  const isMinor = change.kind === 'blobs' && size === 'md';
  return (
    <span
      aria-hidden
      className={clsx(
        'flex shrink-0 items-center justify-center rounded-sm border bg-surface',
        size === 'lg' ? 'size-14 text-4xl' : isMinor ? 'mx-1.5 size-7' : 'size-10 text-2xl',
        change.isUpcoming ? 'border-dashed border-foreground-25' : 'border-border'
      )}
    >
      {change.kind === 'fork' ? (
        change.fork.emoji
      ) : (
        <Icon className={clsx('text-foreground-70', size === 'lg' ? 'size-7' : isMinor ? 'size-4' : 'size-5')} />
      )}
    </span>
  );
}

/** Name and page of a change, and what it does in a sentence */
function describe(change: NetworkChange): { name: string; slug: string | null; description: string } {
  switch (change.kind) {
    case 'fork':
      return {
        name: getUpgradeName(change.fork),
        slug: getForkSlug(change.fork),
        description: change.fork.description,
      };
    case 'blobs':
      return {
        name: change.slug?.toUpperCase() ?? 'Blob limit',
        slug: change.slug,
        description: `Up to ${change.maxBlobs} blobs per block.`,
      };
    case 'release':
      return {
        name: change.release.displayName,
        slug: change.release.slug,
        description: change.release.description,
      };
  }
}

/** What a change is called, linked to its page when it has one, and a fork's consensus name when it goes by another */
export function ChangeName({ change }: { change: NetworkChange }): JSX.Element {
  const { name, slug } = describe(change);
  const consensusName = change.kind === 'fork' && change.fork.combinedName ? change.fork.displayName : null;
  return (
    <>
      {slug ? (
        <Link
          to="/ethereum/forks/$fork"
          params={{ fork: slug }}
          className="font-semibold text-foreground hover:text-primary hover:underline"
        >
          {name}
        </Link>
      ) : (
        <span className="font-semibold text-foreground">{name}</span>
      )}
      {consensusName && <span className="text-sm/6 text-foreground-70">{consensusName}</span>}
    </>
  );
}

/** What a change does, in a sentence */
export function ChangeDescription({ change }: { change: NetworkChange }): JSX.Element {
  return (
    <p className="text-sm/5 text-foreground-70">
      {describe(change)
        .description.split(/(EIP-\d+)/)
        .map(part =>
          part.startsWith('EIP-') ? (
            <span key={part} className="whitespace-nowrap">
              {part}
            </span>
          ) : (
            part
          )
        )}
    </p>
  );
}
