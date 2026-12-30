import type { JSX } from 'react';
import type { StateCounts } from '@/pages/ethereum/forks/utils/required-releases';
import { STATES } from './states';

/** Shares (0-1) of stake in one bar, with half marked and how far the updated part is from it */
export function StakeBar({ shares }: { shares: StateCounts }): JSX.Element {
  const gap = 0.5 - shares.updated;
  return (
    <div className="relative pt-8 pb-7">
      <div className="flex h-14 gap-0.5 overflow-hidden rounded-sm">
        {STATES.filter(({ state }) => shares[state] > 0).map(({ state, fillClassName }) => (
          <div key={state} className={fillClassName} style={{ width: `${shares[state] * 100}%` }} />
        ))}
      </div>
      <div className="absolute top-0 bottom-7 left-1/2 -ml-px border-l-2 border-foreground">
        <span className="absolute top-0 left-2 text-sm/6 font-semibold whitespace-nowrap text-foreground">
          Half of stake
        </span>
      </div>
      {gap > 0 && (
        <div
          className="absolute bottom-0 flex h-6 items-center justify-center gap-1 text-xs/5 font-medium whitespace-nowrap text-foreground sm:gap-2"
          style={{ left: `${shares.updated * 100}%`, width: `${gap * 100}%` }}
        >
          <span aria-hidden className="h-px flex-1 bg-foreground-40 max-sm:hidden" />
          <span className="tabular-nums">{(gap * 100).toFixed(1)} points to half</span>
          <span aria-hidden className="h-px flex-1 bg-foreground-40 max-sm:hidden" />
        </div>
      )}
    </div>
  );
}
