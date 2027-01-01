import type { JSX } from 'react';
import { Link } from '@tanstack/react-router';
import clsx from 'clsx';
import type { NetworkChange } from '@/pages/ethereum/forks/utils/fork-timeline';

/** The picture that stands for a change: a fork's animal, or an icon. Dashed while its date isn't agreed */
export function ChangeIcon({ change, size }: { change: NetworkChange; size: 'md' | 'lg' }): JSX.Element {
  const { kind, picture: Picture, standing } = change;
  const isMinor = kind === 'blobs' && size === 'md';
  return (
    <span
      aria-hidden
      className={clsx(
        'flex shrink-0 items-center justify-center rounded-sm border bg-surface',
        size === 'lg' ? 'size-12 text-3xl' : isMinor ? 'mx-1.5 size-7' : 'size-10 text-2xl',
        size === 'md'
          ? 'border-border'
          : standing === 'live'
            ? 'border-2 border-success'
            : standing === 'scheduled'
              ? 'border-foreground-60'
              : 'border-dashed border-foreground-60'
      )}
    >
      {typeof Picture === 'string' ? (
        Picture
      ) : (
        <Picture className={clsx('text-foreground-70', size === 'lg' ? 'size-6' : isMinor ? 'size-4' : 'size-5')} />
      )}
    </span>
  );
}

/** What a change is called, linked to its page when it has one, and a fork's consensus name when it goes by another */
export function ChangeName({ change }: { change: NetworkChange }): JSX.Element {
  const { name, slug, consensusName } = change;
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

/** A sentence about a change, with no EIP number broken over two lines */
export function ChangeText({ text }: { text: string }): JSX.Element {
  return (
    <p className="text-sm/5 text-foreground-70">
      {text.split(/(EIP-\d+)/).map(part =>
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
