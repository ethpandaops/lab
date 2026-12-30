import type { JSX, ReactNode } from 'react';
import clsx from 'clsx';
import type { StakeCounted, StateCounts } from '@/pages/ethereum/forks/utils/required-releases';
import { formatShare } from '@/utils/number';
import { STATES } from './states';

/**
 * How far the updated share is from half. Nothing after activation: stake that can't be told may have updated, so
 * falling short of half then says nothing certain.
 */
function gapLabel(updated: number, active: boolean, half: string): string {
  if (updated > 0.5) return `Over ${half}`;
  if (active) return '';
  const points = ((0.5 - updated) * 100).toFixed(1);
  return points === '0.0' ? `Just under ${half}` : `${points} points to go`;
}

/**
 * Shares (0-1) of stake in one bar, with half marked and how far the updated part is from it. The key under it leaves
 * out the updated share, which the headline above the bar gives.
 */
export function StakeBar({
  shares,
  stake,
  active,
  hint,
}: {
  shares: StateCounts;
  /** Half of known stake isn't the half that must update, so the bar says which one it marks */
  stake: StakeCounted;
  active: boolean;
  /** Explains the share that can't be told, beside it */
  hint: ReactNode;
}): JSX.Element {
  return (
    <div className="w-full">
      <div className="relative pt-6">
        <div className="absolute inset-x-0 top-0 grid grid-cols-2 text-xs/5 font-medium text-foreground">
          <span className="pr-2 text-right tabular-nums">
            {gapLabel(shares.updated, active, stake === 'known' ? 'half of known' : 'half')}
          </span>
          <span className="pl-2 font-semibold">{stake === 'known' ? 'Half of known' : 'Half'}</span>
        </div>
        <div className="flex h-10 gap-0.5 overflow-hidden rounded-sm lg:h-12">
          {STATES.filter(({ state }) => shares[state] > 0).map(({ state, fillClassName }) => (
            <div key={state} className={fillClassName} style={{ width: `${shares[state] * 100}%` }} />
          ))}
        </div>
        <div className="absolute inset-y-0 left-1/2 -ml-px border-l-2 border-foreground" />
      </div>
      <dl className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs/6 sm:gap-x-5 sm:text-sm/6">
        {/* What can't be told keeps its place when it is left out, so what follows stays put */}
        {STATES.map(({ state, label, fillClassName }) => (
          <div
            key={state}
            className={clsx(
              'flex items-center gap-1.5 sm:gap-2',
              state === 'unknown' && shares.unknown === 0 && 'invisible'
            )}
          >
            <dt className="flex items-center gap-1.5 text-foreground sm:gap-2">
              <span aria-hidden className={clsx('size-3.5 rounded-xs', fillClassName)} />
              {label}
            </dt>
            <dd
              className={clsx(
                'flex items-center gap-1.5 font-semibold text-foreground tabular-nums',
                state === 'updated' && 'sr-only'
              )}
            >
              {formatShare(shares[state])}
              {state === 'unknown' && hint}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
