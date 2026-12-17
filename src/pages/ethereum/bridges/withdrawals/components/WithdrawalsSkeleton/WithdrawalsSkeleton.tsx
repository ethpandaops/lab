import type { JSX } from 'react';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';

/** Loading skeleton for the Bridges withdrawals page: the finalization table and the exceptions list */
export function WithdrawalsSkeleton(): JSX.Element {
  return (
    <div className="flex flex-col gap-4">
      <LoadingContainer className="h-64 w-full rounded-sm" shimmer={false} />
      <LoadingContainer className="h-64 w-full rounded-sm" shimmer={false} />
    </div>
  );
}
