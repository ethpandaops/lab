import type { JSX } from 'react';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';

function ChartPair(): JSX.Element {
  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <LoadingContainer className="h-96 w-full rounded-sm" shimmer={false} />
      <LoadingContainer className="h-96 w-full rounded-sm" shimmer={false} />
    </div>
  );
}

/**
 * Loading skeleton for the bunker mode page: the verdict, the two holder sections, the daily moves and their reaction
 * table, signed holders by time since they last signed, those that signed again and their list, the band charts and the
 * largest addresses
 */
export function BunkerModeSkeleton(): JSX.Element {
  return (
    <div className="flex flex-col gap-4">
      <LoadingContainer className="h-28 w-full rounded-sm" shimmer={false} />
      <ChartPair />
      <ChartPair />
      <ChartPair />
      <LoadingContainer className="h-48 w-full rounded-sm" shimmer={false} />
      <ChartPair />
      <ChartPair />
      <LoadingContainer className="h-150 w-full rounded-sm" shimmer={false} />
      <ChartPair />
      <LoadingContainer className="h-150 w-full rounded-sm" shimmer={false} />
    </div>
  );
}
