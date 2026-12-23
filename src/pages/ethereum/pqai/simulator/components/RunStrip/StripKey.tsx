import type { JSX } from 'react';

/** What the marks on a strip stand for */
export function StripKey({ pinned }: { pinned: boolean }): JSX.Element {
  return (
    <ul className="flex items-center gap-4 pr-1.5 text-xs text-muted">
      <li className="flex items-center gap-1.5">
        <span aria-hidden className="h-3 w-px bg-primary-50" />
        Run
      </li>
      <li className="flex items-center gap-1.5">
        <span aria-hidden className="h-4 w-1 rounded-full bg-primary" />
        Middle
      </li>
      {pinned && (
        <li className="flex items-center gap-1.5">
          <span aria-hidden className="size-2 rotate-45 border-2 border-muted" />
          Pinned
        </li>
      )}
      <li className="flex items-center gap-1.5">
        <span aria-hidden className="size-2.5 rounded-full border-2 border-foreground" />
        Core today
      </li>
    </ul>
  );
}
