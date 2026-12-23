import type { JSX } from 'react';

import type { IconButtonProps } from './IconButton.types';

/** A quiet icon with its name in a tooltip */
export function IconButton({ label, onClick, disabled, expanded, children }: IconButtonProps): JSX.Element {
  return (
    <button
      type="button"
      aria-label={label}
      aria-expanded={expanded}
      disabled={disabled}
      onClick={onClick}
      className="group/icon relative flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-sm text-muted transition-colors hover:bg-muted-10 hover:text-foreground focus:outline-hidden focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-50 aria-expanded:text-primary"
    >
      {children}
      <span
        aria-hidden
        className="pointer-events-none absolute top-full right-0 z-20 mt-1 rounded-xs bg-foreground px-2 py-1 text-xs font-medium whitespace-nowrap text-background opacity-0 transition-opacity group-hover/icon:opacity-100 group-hover/icon:delay-300 group-focus-visible/icon:opacity-100 group-aria-expanded/icon:hidden"
      >
        {label}
      </span>
    </button>
  );
}
