import type { JSX } from 'react';
import clsx from 'clsx';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';

function StatsStrip({ count }: { count: number }): JSX.Element {
  return (
    <div
      className={clsx(
        'grid overflow-hidden rounded-sm bg-surface outline -outline-offset-1 outline-border',
        count === 3 ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-2 md:grid-cols-4'
      )}
    >
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="flex flex-col gap-2 px-4 py-3.5 shadow-divider sm:px-5">
          <LoadingContainer className="h-4 w-24 rounded-xs" shimmer={false} />
          <LoadingContainer className="h-8 w-20 rounded-xs" shimmer={false} />
          <LoadingContainer className="h-3 w-28 rounded-xs" shimmer={false} />
        </div>
      ))}
    </div>
  );
}

/**
 * Loading skeleton for the readiness page: the verdict, the compounding stats, projection and thresholds table, the
 * churn capacity stats and charts, then the stake still to move with its entity table
 */
export function ReadinessSkeleton(): JSX.Element {
  return (
    <div className="flex flex-col gap-4">
      <LoadingContainer className="h-36 w-full rounded-sm" shimmer={false} />
      <StatsStrip count={3} />
      <LoadingContainer className="h-110 w-full rounded-sm" shimmer={false} />
      <LoadingContainer className="h-56 w-full rounded-sm" shimmer={false} />
      <StatsStrip count={4} />
      <div className="grid gap-4 xl:grid-cols-2">
        <LoadingContainer className="h-96 w-full rounded-sm" shimmer={false} />
        <LoadingContainer className="h-96 w-full rounded-sm" shimmer={false} />
      </div>
      <LoadingContainer className="h-150 w-full rounded-sm" shimmer={false} />
    </div>
  );
}
