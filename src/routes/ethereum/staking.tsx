import { createFileRoute, Outlet } from '@tanstack/react-router';

export const Route = createFileRoute('/ethereum/staking')({
  component: Outlet,
  beforeLoad: () => ({
    getTitle: () => 'Staking',
    getBreadcrumb: () => ({ label: 'Staking', clickable: false }),
  }),
});
