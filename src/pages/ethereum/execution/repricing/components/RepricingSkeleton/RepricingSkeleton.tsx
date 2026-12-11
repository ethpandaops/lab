import type { JSX } from 'react';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';

/** The two failure charts, side by side from the xl breakpoint */
const charts = (
  <div className="grid gap-4 xl:grid-cols-2">
    <LoadingContainer className="h-100 w-full rounded-sm" shimmer={false} />
    <LoadingContainer className="h-100 w-full rounded-sm" shimmer={false} />
  </div>
);

/** Loading skeleton for the repricing page: the two failure charts and the recipients table, or the charts alone */
export function RepricingSkeleton({ chartOnly = false }: { chartOnly?: boolean }): JSX.Element {
  if (chartOnly) return charts;
  return (
    <div className="flex flex-col gap-4">
      {charts}
      <LoadingContainer className="h-150 w-full rounded-sm" shimmer={false} />
    </div>
  );
}
