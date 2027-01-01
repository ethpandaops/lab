import type { JSX } from 'react';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';

/** Loading skeleton for the Requests tab: the graphs per request type, the queue and the sender table */
export function RequestsSkeleton(): JSX.Element {
  return (
    <>
      <LoadingContainer className="h-160 w-full rounded-sm xl:h-86" shimmer={false} />
      <LoadingContainer className="h-96 w-full rounded-sm" shimmer={false} />
      <LoadingContainer className="h-80 w-full rounded-sm" shimmer={false} />
    </>
  );
}
