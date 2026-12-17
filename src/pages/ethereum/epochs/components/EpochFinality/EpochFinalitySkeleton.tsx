import type { JSX } from 'react';
import { Card } from '@/components/Layout/Card';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';

/** Loading skeleton for the Finality card: the summary, the root and the client chips */
export function EpochFinalitySkeleton(): JSX.Element {
  return (
    <Card title="Finality">
      <div className="flex flex-col gap-4">
        <LoadingContainer className="h-5 w-64 rounded-xs" />
        <LoadingContainer className="h-5 w-full max-w-xl rounded-xs" />
        <LoadingContainer className="h-6 w-full rounded-xs" />
      </div>
    </Card>
  );
}
