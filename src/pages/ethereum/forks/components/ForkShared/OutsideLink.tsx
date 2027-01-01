import type { JSX } from 'react';
import { ArrowTopRightOnSquareIcon } from '@heroicons/react/16/solid';

export const QUIET_LINK_CLASS_NAME =
  'inline-flex items-center gap-1 text-xs/5 text-foreground underline decoration-foreground-25 underline-offset-4 hover:decoration-foreground';

/** A small link out of Lab */
export function OutsideLink({ href, children }: { href: string; children: string }): JSX.Element {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={QUIET_LINK_CLASS_NAME}>
      {children}
      <ArrowTopRightOnSquareIcon aria-hidden className="size-3.5 text-foreground-60" />
    </a>
  );
}
