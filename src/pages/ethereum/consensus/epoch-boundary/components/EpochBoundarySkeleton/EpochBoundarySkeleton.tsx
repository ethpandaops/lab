import type { JSX } from 'react';
import { Card } from '@/components/Layout/Card';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';

/** Card bodies in page order, on a phone and beside a sidebar: the comparison, timing, arrivals, operators and clients */
const BODY_CLASSES = ['h-256 lg:h-134', 'h-114 lg:h-97', 'h-133 lg:h-115', 'h-86 lg:h-103', 'h-166 lg:h-144'];

/** Loading skeleton for the Epoch Boundary page: the same stack of cards at the heights they load to */
export function EpochBoundarySkeleton(): JSX.Element {
  return (
    <div className="flex flex-col gap-4">
      {BODY_CLASSES.map(bodyClassName => (
        <Card
          key={bodyClassName}
          header={
            <div className="flex flex-col gap-1">
              <LoadingContainer className="h-6 w-48" />
              <LoadingContainer className="h-4 w-full max-w-md" />
            </div>
          }
        >
          <LoadingContainer className={bodyClassName} />
        </Card>
      ))}
    </div>
  );
}
