import { createFileRoute } from '@tanstack/react-router';

import { IndexPage } from '@/pages/ethereum/validators';
import { validatorsSearchSchema } from '@/pages/ethereum/validators/constants';

export const Route = createFileRoute('/ethereum/validators/')({
  component: IndexPage,
  validateSearch: validatorsSearchSchema,
  beforeLoad: () => ({
    getBreadcrumb: () => ({ show: false }),
  }),
});
