import { createFileRoute, redirect } from '@tanstack/react-router';

export const Route = createFileRoute('/ethereum/bridges/')({
  beforeLoad: ({ search }) => {
    throw redirect({ to: '/ethereum/bridges/overview', search });
  },
});
