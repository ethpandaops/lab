import type { JSX } from 'react';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';

/** Loading skeleton for the Requests tab: the four stats, the daily chart and the sender table */
export function RequestsSkeleton(): JSX.Element {
  return (
    <div className="flex flex-col gap-6">
      <LoadingContainer className="h-48 w-full rounded-sm xl:h-24" shimmer={false} />
      <LoadingContainer className="h-96 w-full rounded-sm" shimmer={false} />
      <LoadingContainer className="h-80 w-full rounded-sm" shimmer={false} />
    </div>
  );
}
