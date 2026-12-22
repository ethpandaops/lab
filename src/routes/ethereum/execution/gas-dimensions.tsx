import { createFileRoute, redirect } from '@tanstack/react-router';

import { glamsterdamSearchSchema } from '@/utils/glamsterdam-search';

/**
 * Gas Dimensions is gone: what state gas paid for is on State Growth, and execution and state gas are on Execution
 * Overview's gas chart. Its range, 30 days unless the link picked another, carries over to both.
 */
export const Route = createFileRoute('/ethereum/execution/gas-dimensions')({
  validateSearch: glamsterdamSearchSchema,
  beforeLoad: ({ search, location }) => {
    if (location.hash === 'state-growth') {
      throw redirect({ to: '/ethereum/execution/state-growth', search, hash: 'state-growth', replace: true });
    }
    throw redirect({
      to: '/ethereum/execution/overview',
      search: { ...search, t: search.t ?? '30d' },
      hash: 'gas-chart',
      replace: true,
    });
  },
});
