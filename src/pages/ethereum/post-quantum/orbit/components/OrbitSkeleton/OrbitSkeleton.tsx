import type { JSX } from 'react';

import { LoadingContainer } from '@/components/Layout/LoadingContainer';

/**
 * Loading skeleton for the PQ-Orbit page in the shape of what it opens on: the Count by table, the tabs, and the Today
 * tab's holder bar with its thresholds and the change chart.
 */
export function OrbitSkeleton(): JSX.Element {
  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-3">
        <LoadingContainer className="h-5 w-40 rounded-sm" shimmer={false} />
        <LoadingContainer className="h-36 w-full rounded-sm" shimmer={false} />
        <LoadingContainer className="h-8 w-96 max-w-full rounded-sm" shimmer={false} />
      </div>
      <LoadingContainer className="h-10 w-56 rounded-sm" shimmer={false} />
      <div className="flex flex-col gap-3">
        <LoadingContainer className="h-6 w-80 max-w-full rounded-sm" shimmer={false} />
        <LoadingContainer className="h-96 w-full rounded-sm" shimmer={false} />
      </div>
      <div className="flex flex-col gap-3">
        <LoadingContainer className="h-6 w-56 rounded-sm" shimmer={false} />
        <LoadingContainer className="h-96 w-full rounded-sm" shimmer={false} />
      </div>
    </div>
  );
}
