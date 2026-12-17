import type { JSX } from 'react';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';

/** Loading skeleton for the Bridges withdrawals page: the chain table, the per-day chart and the exceptions list */
export function WithdrawalsSkeleton(): JSX.Element {
  return (
    <div className="flex flex-col gap-4">
      <LoadingContainer className="h-80 w-full rounded-sm" shimmer={false} />
      <LoadingContainer className="h-96 w-full rounded-sm" shimmer={false} />
      <LoadingContainer className="h-80 w-full rounded-sm" shimmer={false} />
    </div>
  );
}
