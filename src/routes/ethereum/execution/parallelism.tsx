import { createFileRoute } from '@tanstack/react-router';
import { createRedirect } from '@/utils/redirect';

/** Parallelism became part of Block Access Lists; the old link keeps its range and the chart it points to */
export const Route = createFileRoute('/ethereum/execution/parallelism')(
  createRedirect('/ethereum/execution/block-access-lists', {})
);
