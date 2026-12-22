import type { JSX } from 'react';
import { Card } from '@/components/Layout/Card';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';

/** Card body heights, in page order: the comparison, the trend, the timing, the first-seen chart, then the tables */
const CARD_HEIGHTS = [360, 260, 280, 260, 360];

/**
 * Loading skeleton for the Epoch Boundary page: the same stack of cards, so the layout does
 * not shift when data arrives.
 */
export function EpochBoundarySkeleton(): JSX.Element {
  return (
    <div className="flex flex-col gap-4">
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
