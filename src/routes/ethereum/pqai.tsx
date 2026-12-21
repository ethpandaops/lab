import { createFileRoute, Outlet } from '@tanstack/react-router';

export const Route = createFileRoute('/ethereum/pqai')({
  component: Outlet,
  beforeLoad: () => ({
    getBreadcrumb: () => ({ label: 'PQAI', clickable: false }),
  }),
});
