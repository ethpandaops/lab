import type { JSX } from 'react';

import { Card } from '@/components/Layout/Card';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';

/** Card bodies in page order: size, speedup ceiling, overlap and the latest day's blocks */
const BODY_CLASSES = ['h-140 lg:h-80', 'h-140 lg:h-85', 'h-75', 'h-100'];

/** Loading skeleton for the block access lists page: the same stack of cards at the heights they load to */
export function BlockAccessListsSkeleton(): JSX.Element {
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
