import type { JSX } from 'react';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';

/** Loading skeleton for the Bridges proofs page: the cadence table, the contested list and the LayerZero and verifier cards */
export function ProofsSkeleton(): JSX.Element {
  return (
    <div className="flex flex-col gap-4">
      <LoadingContainer className="h-80 w-full rounded-sm" shimmer={false} />
      <LoadingContainer className="h-64 w-full rounded-sm" shimmer={false} />
      <LoadingContainer className="h-32 w-full rounded-sm" shimmer={false} />
      <LoadingContainer className="h-96 w-full rounded-sm" shimmer={false} />
    </div>
  );
}
