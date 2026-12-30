import type { JSX, ReactNode } from 'react';
import { useTween } from '@/pages/ethereum/forks/hooks/useTween';
import type { StakeCounted, StateCounts } from '@/pages/ethereum/forks/utils/required-releases';
import { formatShare } from '@/utils/number';
import { StakeBar } from './StakeBar';

/** The updated share over the bar that measures it against half */
export function Headline({
  shares,
  stake,
  active,
  gained = 0,
  byNodes,
  hint,
}: {
  shares: StateCounts;
  stake: StakeCounted;
  active: boolean;
  /** Change of the updated share (0-1) in a day */
  gained?: number;
  /** The updated share (0-1) of all stake going by the nodes seen, when that is what the shares are of */
  byNodes?: number;
  /** Explains the share that can't be told */
  hint: ReactNode;
}): JSX.Element {
  const [updated = 0, old = 0, unknown = 0] = useTween([shares.updated, shares.old, shares.unknown]);
  const points = Math.abs(gained * 100).toFixed(1);
  return (
    <>
      <div className="flex min-h-15 items-center gap-x-3 max-sm:min-h-20">
        <span className="text-5xl font-semibold tracking-tight text-success tabular-nums lg:text-6xl">
          {formatShare(updated)}
        </span>
        <div>
          <p className="text-base/5 text-foreground sm:text-lg/6">
            of {stake === 'known' && 'known '}stake {active ? 'looked' : 'looks'} updated
          </p>
          <p className="flex flex-wrap gap-x-3 text-xs/5 text-foreground-70 tabular-nums">
            {!active && points !== '0.0' && (
              <span>
                {gained > 0 ? '+' : '−'}
                {points} points in a day
              </span>
            )}
            {byNodes !== undefined && <span>About {formatShare(byNodes, 0)} going by nodes</span>}
          </p>
        </div>
      </div>
      <StakeBar shares={{ updated, old, unknown }} stake={stake} active={active} hint={hint} />
    </>
  );
}
