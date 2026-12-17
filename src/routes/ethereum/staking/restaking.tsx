import { createFileRoute } from '@tanstack/react-router';
import { RestakingPage } from '@/pages/ethereum/staking';
import { stakingSearchSchema } from '@/pages/ethereum/staking/constants';

export const Route = createFileRoute('/ethereum/staking/restaking')({
  component: RestakingPage,
  validateSearch: stakingSearchSchema,
  beforeLoad: () => ({
    getBreadcrumb: () => ({ label: 'Restaking', clickable: false }),
  }),
  head: () => ({
    meta: [
      { title: `Restaking | ${import.meta.env.VITE_BASE_TITLE}` },
      {
        name: 'description',
        content:
          'Validators restaked through EigenLayer, the balance their pods have proven, its operators and slashings.',
      },
      { property: 'og:url', content: `${import.meta.env.VITE_BASE_URL}/ethereum/staking/restaking` },
      { property: 'og:type', content: 'website' },
      { property: 'og:title', content: `Restaking | ${import.meta.env.VITE_BASE_TITLE}` },
      {
        property: 'og:description',
        content:
          'Validators restaked through EigenLayer, the balance their pods have proven, its operators and slashings.',
      },
      { name: 'twitter:url', content: `${import.meta.env.VITE_BASE_URL}/ethereum/staking/restaking` },
      { name: 'twitter:title', content: `Restaking | ${import.meta.env.VITE_BASE_TITLE}` },
      {
        name: 'twitter:description',
        content:
          'Validators restaked through EigenLayer, the balance their pods have proven, its operators and slashings.',
      },
    ],
  }),
});
