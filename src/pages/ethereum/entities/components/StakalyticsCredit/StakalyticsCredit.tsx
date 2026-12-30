import type { JSX, ReactNode } from 'react';
import clsx from 'clsx';

/**
 * Attribution the Stakalytics entity labels are licensed under, for every page that shows them. `changed` says the page
 * shows them altered, and `neutral` leaves out the brand colour.
 */
export function StakalyticsCredit({
  changed = false,
  neutral = false,
  children,
}: {
  changed?: boolean;
  neutral?: boolean;
  /** Words after the credit, on its line */
  children?: ReactNode;
}): JSX.Element {
  const linkClassName = neutral
    ? 'text-foreground underline decoration-foreground-25 underline-offset-4 hover:decoration-foreground'
    : 'text-primary hover:underline';
  return (
    <p className={clsx('text-xs/5', neutral ? 'text-foreground-70' : 'text-muted')}>
      Entity labels from{' '}
      <a href="https://pintail.xyz/staking" target="_blank" rel="noopener noreferrer" className={linkClassName}>
        Stakalytics
      </a>
      ,{' '}
      <a
        href="https://creativecommons.org/licenses/by/4.0/"
        target="_blank"
        rel="noopener noreferrer"
        className={linkClassName}
      >
        CC BY 4.0
      </a>
      {changed && ', with changes'}
      {children}
    </p>
  );
}
