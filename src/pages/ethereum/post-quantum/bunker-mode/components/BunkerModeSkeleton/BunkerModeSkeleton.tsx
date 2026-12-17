import type { JSX } from 'react';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';

/**
 * Loading skeleton for the bunker mode page: the verdict, the large moves, where the holders' ETH sits, the daily moves into and out of
 * never-signed addresses, and the largest addresses
 */
export function BunkerModeSkeleton(): JSX.Element {
  return (
    <div className="flex flex-col gap-10">
      <LoadingContainer className="h-28 w-full rounded-sm" shimmer={false} />
      <LoadingContainer className="h-100 w-full rounded-sm" shimmer={false} />
      <LoadingContainer className="h-110 w-full rounded-sm" shimmer={false} />
      <LoadingContainer className="h-100 w-full rounded-sm" shimmer={false} />
      <LoadingContainer className="h-150 w-full rounded-sm" shimmer={false} />
    </div>
  );
}
