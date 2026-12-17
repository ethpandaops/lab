import { createFileRoute, Outlet } from '@tanstack/react-router';

import { bridgesSearchSchema } from '@/pages/ethereum/bridges/constants';

export const Route = createFileRoute('/ethereum/bridges')({
  component: Outlet,
  validateSearch: bridgesSearchSchema,
  beforeLoad: () => ({
    getBreadcrumb: () => ({ label: 'Bridges', clickable: false }),
  }),
});
