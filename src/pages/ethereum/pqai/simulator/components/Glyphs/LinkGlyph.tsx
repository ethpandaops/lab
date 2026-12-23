import type { JSX } from 'react';
import clsx from 'clsx';

const PART = 'fill-none transition-all duration-300 ease-out motion-reduce:transition-none';

/** A link whose halves part for a tick once it is copied */
export function LinkGlyph({ copied }: { copied: boolean }): JSX.Element {
  return (
    <svg
      viewBox="0 0 20 20"
      aria-hidden
      className="size-5"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path
        d="M8.6 11.4a3.2 3.2 0 0 0 4.5 0l2.6-2.6a3.2 3.2 0 0 0-4.5-4.5l-1 1"
        className={clsx(PART, 'stroke-current', copied && 'translate-x-1 -translate-y-1 opacity-0')}
      />
      <path
        d="M11.4 8.6a3.2 3.2 0 0 0-4.5 0l-2.6 2.6a3.2 3.2 0 0 0 4.5 4.5l1-1"
        className={clsx(PART, 'stroke-current', copied && '-translate-x-1 translate-y-1 opacity-0')}
      />
      <path
        d="M4.5 10.5l3.7 3.7 7.3-8"
        pathLength={1}
        strokeDasharray={1}
        className={clsx(PART, 'stroke-primary', !copied && 'opacity-0')}
        strokeWidth={2}
        strokeDashoffset={copied ? 0 : 1}
      />
    </svg>
  );
}
