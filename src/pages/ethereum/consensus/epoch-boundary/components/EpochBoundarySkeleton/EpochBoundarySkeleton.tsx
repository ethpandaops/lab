import type { JSX } from 'react';
import { Card } from '@/components/Layout/Card';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';

/** Card bodies in page order, on a phone and beside a sidebar: the comparison, operators, timing, arrivals and clients */
const BODY_CLASSES = ['h-256 lg:h-164', 'h-86 lg:h-103', 'h-114 lg:h-97', 'h-133 lg:h-82', 'h-140 lg:h-120'];

/** Loading skeleton for the Epoch Boundary page: the same stack of cards at the heights they load to */
export function EpochBoundarySkeleton(): JSX.Element {
  return (
    <div className="flex flex-col gap-4">
      {BODY_CLASSES.map(bodyClassName => (
        <Card key={bodyClassName} header={<LoadingContainer className="h-6 w-full max-w-md" />}>
          <LoadingContainer className={bodyClassName} />
        </Card>
      ))}
    </div>
  );
}
