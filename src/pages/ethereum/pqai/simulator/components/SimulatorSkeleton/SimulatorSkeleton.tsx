import type { JSX } from 'react';

import { LoadingContainer } from '@/components/Layout/LoadingContainer';

/** The rings, in shape, while the validators load */
export function SimulatorSkeleton(): JSX.Element {
  return (
    <div className="relative mx-auto aspect-square w-full max-w-lg p-3 lg:max-w-svh-less-79 lg:min-w-56 @7xl/page:max-w-lg">
      <LoadingContainer className="size-full rounded-full!" />
      <div className="absolute inset-1/6 rounded-full bg-surface" />
    </div>
  );
}
