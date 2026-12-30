import type { JSX } from 'react';
import clsx from 'clsx';
import type { StateCounts } from '@/pages/ethereum/forks/utils/required-releases';
import { formatShare } from '@/utils/number';
import { STATES } from './states';

/**
 * Shares (0-1) of stake in one bar, with half marked and how far the updated part is from it. The key under it leaves
 * out the updated share, which the headline above the bar gives.
 */
export function StakeBar({ shares, active }: { shares: StateCounts; active: boolean }): JSX.Element {
  const gap = 0.5 - shares.updated;
  return (
    <div className="w-full">
      <div className="relative pt-6">
        <div className="absolute inset-x-0 top-0 grid grid-cols-2 text-xs/5 font-medium text-foreground">
          <span className="pr-2 text-right tabular-nums">
            {gap > 0 && `${(gap * 100).toFixed(1)} points ${active ? 'short' : 'to go'}`}
          </span>
          <span className="pl-2 font-semibold">Half of stake</span>
        </div>
        <div className="flex h-10 gap-0.5 overflow-hidden rounded-sm">
          {STATES.filter(({ state }) => shares[state] > 0).map(({ state, fillClassName }) => (
            <div key={state} className={fillClassName} style={{ width: `${shares[state] * 100}%` }} />
          ))}
        </div>
        <div className="absolute inset-y-0 left-1/2 -ml-px border-l-2 border-foreground" />
      </div>
      <dl className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs/6 sm:gap-x-5 sm:text-sm/6">
        {STATES.map(({ state, label, fillClassName }) => (
          <div key={state} className="flex items-center gap-1.5 sm:gap-2">
            <dt className="flex items-center gap-1.5 text-foreground sm:gap-2">
              <span aria-hidden className={clsx('size-3.5 rounded-xs', fillClassName)} />
              {label}
            </dt>
            <dd className={clsx('font-semibold text-foreground tabular-nums', state === 'updated' && 'sr-only')}>
              {formatShare(shares[state])}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
