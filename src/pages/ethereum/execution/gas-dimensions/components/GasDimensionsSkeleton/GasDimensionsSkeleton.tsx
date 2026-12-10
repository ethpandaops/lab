import type { JSX } from 'react';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';

/** Loading skeleton for the gas dimensions page: the utilisation chart, two charts side by side and the buyers table */
export function GasDimensionsSkeleton(): JSX.Element {
  return (
    <div className="flex flex-col gap-4">
      <LoadingContainer className="h-100 w-full rounded-sm" shimmer={false} />
      <div className="grid gap-4 xl:grid-cols-2">
        <LoadingContainer className="h-96 w-full rounded-sm" shimmer={false} />
        <LoadingContainer className="h-96 w-full rounded-sm" shimmer={false} />
      </div>
      <LoadingContainer className="h-120 w-full rounded-sm" shimmer={false} />
    </div>
  );
}
