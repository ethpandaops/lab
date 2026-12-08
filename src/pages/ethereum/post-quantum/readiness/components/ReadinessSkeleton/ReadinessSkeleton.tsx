import type { JSX } from 'react';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';

/**
 * Loading skeleton for the readiness page: the verdict, the projection and thresholds table, the churn charts and the
 * entity table
 */
export function ReadinessSkeleton(): JSX.Element {
  return (
    <div className="flex flex-col gap-4">
      <LoadingContainer className="h-36 w-full rounded-sm" shimmer={false} />
      <LoadingContainer className="h-110 w-full rounded-sm" shimmer={false} />
      <LoadingContainer className="h-56 w-full rounded-sm" shimmer={false} />
      <div className="grid gap-4 xl:grid-cols-2">
        <LoadingContainer className="h-96 w-full rounded-sm" shimmer={false} />
        <LoadingContainer className="h-96 w-full rounded-sm" shimmer={false} />
      </div>
      <LoadingContainer className="h-150 w-full rounded-sm" shimmer={false} />
    </div>
  );
}
