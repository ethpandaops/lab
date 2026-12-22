import type { JSX } from 'react';

import { Card } from '@/components/Layout/Card';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';
import { THRESHOLDS } from '@/pages/ethereum/pqai/orbit/constants';

/** The results' shape while the validators load */
export function SimulatorSkeleton(): JSX.Element {
  return (
    <>
      <LoadingContainer className="h-8 w-50" />
      <Card title="Who holds the core" subtitle="Each line is one run, split by holder from largest to smallest">
        <div className="flex flex-col gap-4 pt-6">
          <LoadingContainer className="h-10 w-full" />
          <LoadingContainer className="h-75 w-full sm:h-100" />
        </div>
      </Card>
      <div className="grid gap-px overflow-hidden rounded-sm bg-surface outline -outline-offset-1 outline-border sm:grid-cols-3">
        {THRESHOLDS.map(t => (
          <div key={t.id} className="flex flex-col gap-3 p-5">
            <LoadingContainer className="h-5 w-32" />
            <LoadingContainer className="h-9 w-28" />
            <LoadingContainer className="h-32 w-full" />
          </div>
        ))}
      </div>
    </>
  );
}
