import { createFileRoute, redirect } from '@tanstack/react-router';

/** Validator Requests is now Validators' Requests tab; its range and request type carry over. */
export const Route = createFileRoute('/ethereum/consensus/validator-requests')({
  beforeLoad: ({ search, location }) => {
    throw redirect({
      to: '/ethereum/validators',
      search: { ...search, tab: 'requests' },
      hash: location.hash || undefined,
      replace: true,
    });
  },
});
