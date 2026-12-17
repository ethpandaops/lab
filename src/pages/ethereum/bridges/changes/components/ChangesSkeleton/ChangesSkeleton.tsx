import type { JSX } from 'react';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';

/** Loading skeleton for the Bridges changes page: the timeline */
export function ChangesSkeleton(): JSX.Element {
  return <LoadingContainer className="h-120 w-full rounded-sm" shimmer={false} />;
}
