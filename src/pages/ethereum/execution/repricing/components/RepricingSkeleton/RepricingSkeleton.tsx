import type { JSX } from 'react';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';

/** Loading skeleton for the repricing page: the failure chart and the recipients table */
export function RepricingSkeleton(): JSX.Element {
  return (
    <div className="flex flex-col gap-4">
      <LoadingContainer className="h-100 w-full rounded-sm" shimmer={false} />
      <LoadingContainer className="h-150 w-full rounded-sm" shimmer={false} />
    </div>
  );
}
