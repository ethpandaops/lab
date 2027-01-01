import type { JSX } from 'react';
import { Card } from '@/components/Layout/Card';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';

const STOPS = ['live', 'next', 'later'];
const ROWS = ['a', 'b', 'c', 'd', 'e', 'f'];

/** The page's cards before the network's configuration is known */
export function ForksSkeleton(): JSX.Element {
  return (
    <div className="flex flex-col gap-4">
      <Card>
        <div className="flex gap-6">
          {STOPS.map(stop => (
            <div key={stop} className="flex grow flex-col gap-3 not-first:max-lg:hidden">
              <LoadingContainer className="size-12 rounded-sm" />
              <LoadingContainer className="h-6 w-32" />
              <LoadingContainer className="h-5 w-40" />
              <LoadingContainer className="h-32 w-full max-w-xs rounded-xs" />
            </div>
          ))}
        </div>
      </Card>
      <Card header={<h2 className="text-sm/6 font-semibold text-foreground">Fork timeline</h2>}>
        <div className="flex flex-col gap-5">
          <LoadingContainer className="h-16 w-full rounded-sm" />
          {ROWS.map(row => (
            <div key={row} className="flex gap-4">
              <LoadingContainer className="size-10 rounded-sm" />
              <div className="flex grow flex-col gap-1.5">
                <LoadingContainer className="h-5 w-32" />
                <LoadingContainer className="h-4 w-full max-w-lg" />
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
