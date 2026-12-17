import type { JSX } from 'react';

import { LoadingContainer } from '@/components/Layout/LoadingContainer';

/** Loading skeleton for the staking pages: a table or stats, then a row of two charts */
export function StakingSkeleton(): JSX.Element {
  return (
    <div className="flex flex-col gap-10">
      <LoadingContainer className="h-64 w-full rounded-sm" shimmer={false} />
      <div className="grid gap-4 xl:grid-cols-2">
        <LoadingContainer className="h-96 w-full rounded-sm" shimmer={false} />
        <LoadingContainer className="h-96 w-full rounded-sm" shimmer={false} />
      </div>
    </div>
  );
}
