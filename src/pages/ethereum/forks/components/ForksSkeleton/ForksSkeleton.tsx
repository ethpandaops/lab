import type { JSX } from 'react';
import { Card } from '@/components/Layout/Card';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';

const ROWS = ['a', 'b', 'c', 'd', 'e', 'f'];

/** The page's cards before the network's configuration is known */
export function ForksSkeleton(): JSX.Element {
  return (
    <div className="flex flex-col gap-4">
      <Card header={<h2 className="text-sm/6 font-semibold text-foreground">Live now</h2>}>
        <div className="flex gap-4">
          <LoadingContainer className="size-14 rounded-sm" />
          <div className="flex grow flex-col gap-2">
            <LoadingContainer className="h-7 w-40" />
            <LoadingContainer className="h-5 w-full max-w-lg" />
          </div>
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
