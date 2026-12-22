import { createFileRoute, redirect } from '@tanstack/react-router';

/** Execution requests is now Validator Requests; its range and request type carry over. */
export const Route = createFileRoute('/ethereum/validators/execution-requests')({
  beforeLoad: ({ search, location }) => {
    throw redirect({
      to: '/ethereum/consensus/validator-requests',
      search,
      hash: location.hash || undefined,
      replace: true,
    });
  },
});
