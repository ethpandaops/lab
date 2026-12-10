import type { JSX } from 'react';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';

/** Loading skeleton for the repricing page: the failure chart and the recipients table, or the chart alone */
export function RepricingSkeleton({ chartOnly = false }: { chartOnly?: boolean }): JSX.Element {
  if (chartOnly) return <LoadingContainer className="h-85 w-full rounded-sm" shimmer={false} />;
  return (
    <div className="flex flex-col gap-4">
      <LoadingContainer className="h-100 w-full rounded-sm" shimmer={false} />
      <LoadingContainer className="h-150 w-full rounded-sm" shimmer={false} />
    </div>
  );
}
