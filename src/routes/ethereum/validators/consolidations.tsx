import { createFileRoute, redirect } from '@tanstack/react-router';

import { validatorsSearchSchema } from '@/pages/ethereum/validators/constants';

/**
 * The Consolidations page is gone: Validators' Requests tab has its requests and queue. Its range carries over, and it
 * opened on all of its history.
 */
export const Route = createFileRoute('/ethereum/validators/consolidations')({
  validateSearch: validatorsSearchSchema,
  beforeLoad: ({ search, location }) => {
    throw redirect({
      to: '/ethereum/validators',
      search: { ...search, tab: 'requests', type: 'consolidation', t: search.t ?? 'all' },
      hash: location.hash === 'queue' ? 'queue' : undefined,
      replace: true,
    });
  },
});
