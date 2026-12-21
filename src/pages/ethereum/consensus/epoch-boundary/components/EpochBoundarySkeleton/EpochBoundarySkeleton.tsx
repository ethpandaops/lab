import type { JSX } from 'react';
import { Card } from '@/components/Layout/Card';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';

/** Card body heights, in page order: the trend, first-seen and position charts, then the entity table */
const CARD_HEIGHTS = [260, 300, 300, 320];

/**
 * Loading skeleton for the Epoch Boundary page: the headline figures, then the same stack of cards, so the layout does
 * not shift when data arrives.
 */
export function EpochBoundarySkeleton(): JSX.Element {
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-px sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <LoadingContainer key={index} className="h-24 rounded-xs" />
        ))}
      </div>
      {CARD_HEIGHTS.map((height, index) => (
        <Card key={index} header={<LoadingContainer className="h-6 w-48" />}>
          <div style={{ height }}>
            <LoadingContainer className="size-full" />
          </div>
        </Card>
      ))}
    </div>
  );
}
