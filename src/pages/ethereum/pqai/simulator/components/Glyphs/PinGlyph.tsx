import type { JSX } from 'react';
import clsx from 'clsx';

const SHAPE = 'M5.5 3.5h9a1 1 0 0 1 1 1v12L10 13.2 4.5 16.5v-12a1 1 0 0 1 1-1z';

/** A bookmark that fills from the top when a scenario is pinned, and empties when it is let go */
export function PinGlyph({ pinned }: { pinned: boolean }): JSX.Element {
  return (
    <svg viewBox="0 0 20 20" aria-hidden className="size-5" strokeWidth={1.5} strokeLinejoin="round">
      <path
        d={SHAPE}
        className={clsx(
          'origin-top fill-primary transition-transform duration-300 ease-out motion-reduce:transition-none',
          pinned ? 'scale-y-100' : 'scale-y-0'
        )}
      />
      <path d={SHAPE} className={pinned ? 'fill-none stroke-primary' : 'fill-none stroke-current'} />
    </svg>
  );
}
