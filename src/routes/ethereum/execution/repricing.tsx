import { createFileRoute, redirect } from '@tanstack/react-router';
import { z } from 'zod';

const repricingSearchSchema = z.object({
  t: z.enum(['fork', '7d', '30d', '90d', '1y', 'all']).optional().catch(undefined),
});

/**
 * Repricing Watch is gone: its fork week is on the Glamsterdam fork page, and its failure chart on Execution Overview,
 * which has every other range it had. Without one it opened on the last 30 days.
 */
export const Route = createFileRoute('/ethereum/execution/repricing')({
  validateSearch: repricingSearchSchema,
  beforeLoad: ({ search: { t, ...search } }) => {
    if (t === 'fork') {
      throw redirect({ to: '/ethereum/forks/$fork', params: { fork: 'glamsterdam' }, search, replace: true });
    }
    throw redirect({
      to: '/ethereum/execution/overview',
      search: { ...search, t: t ?? '30d' },
      hash: 'failed-transactions',
      replace: true,
    });
  },
});
