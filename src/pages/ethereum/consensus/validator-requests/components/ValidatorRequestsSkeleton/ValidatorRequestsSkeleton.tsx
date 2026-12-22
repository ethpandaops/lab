import type { JSX } from 'react';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';

/** Loading skeleton for the validator requests page: the four stats, the daily chart and the sender table */
export function ValidatorRequestsSkeleton(): JSX.Element {
  return (
    <div className="flex flex-col gap-6">
      <LoadingContainer className="h-48 w-full rounded-sm xl:h-24" shimmer={false} />
      <LoadingContainer className="h-96 w-full rounded-sm" shimmer={false} />
      <LoadingContainer className="h-80 w-full rounded-sm" shimmer={false} />
    </div>
  );
}
