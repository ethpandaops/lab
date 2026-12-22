import { createFileRoute, redirect } from '@tanstack/react-router';

/** Execution requests is now Validators' Requests tab; its range and request type carry over. */
export const Route = createFileRoute('/ethereum/validators/execution-requests')({
  beforeLoad: ({ search, location }) => {
    throw redirect({
      to: '/ethereum/validators',
      search: { ...search, tab: 'requests' },
      hash: location.hash || undefined,
      replace: true,
    });
  },
});
