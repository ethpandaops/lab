import type { JSX } from 'react';

const linkClassName = 'text-primary hover:underline';

/**
 * Attribution the Stakalytics entity labels are licensed under, for every page that shows them.
 */
export function StakalyticsCredit(): JSX.Element {
  return (
    <p className="text-xs/5 text-muted">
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
    </p>
  );
}
