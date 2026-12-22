import { createFileRoute, redirect } from '@tanstack/react-router';

import { validatorRequestsSearchSchema } from '@/pages/ethereum/consensus/validator-requests/constants';

/**
 * The Consolidations page is gone: Validator Requests has its requests and queue. Its range carries over, and it
 * opened on all of its history.
 */
export const Route = createFileRoute('/ethereum/validators/consolidations')({
  validateSearch: validatorRequestsSearchSchema,
  beforeLoad: ({ search, location }) => {
    throw redirect({
      to: '/ethereum/consensus/validator-requests',
      search: { ...search, type: 'consolidation', t: search.t ?? 'all' },
      hash: location.hash === 'queue' ? 'queue' : undefined,
      replace: true,
    });
  },
});
