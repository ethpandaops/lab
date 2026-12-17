import { createFileRoute } from '@tanstack/react-router';
import { IndexPage } from '@/pages/ethereum/staking';
import { stakingSearchSchema } from '@/pages/ethereum/staking/constants';

export const Route = createFileRoute('/ethereum/staking/')({
  component: IndexPage,
  validateSearch: stakingSearchSchema,
  beforeLoad: () => ({
    getBreadcrumb: () => ({ show: false }),
  }),
  head: () => ({
    meta: [
      { title: `Staking | ${import.meta.env.VITE_BASE_TITLE}` },
      {
        name: 'description',
        content:
          'Exchange rate, APR, withdrawal queue and net ETH flow of Lido, ether.fi, cbETH and Rocket Pool, and validators restaked through EigenLayer.',
      },
      { property: 'og:url', content: `${import.meta.env.VITE_BASE_URL}/ethereum/staking` },
      { property: 'og:type', content: 'website' },
      { property: 'og:title', content: `Staking | ${import.meta.env.VITE_BASE_TITLE}` },
      {
        property: 'og:description',
        content:
          'Exchange rate, APR, withdrawal queue and net ETH flow of Lido, ether.fi, cbETH and Rocket Pool, and validators restaked through EigenLayer.',
      },
      { property: 'og:image', content: `${import.meta.env.VITE_BASE_URL}/images/ethereum/staking.png` },
      { name: 'twitter:url', content: `${import.meta.env.VITE_BASE_URL}/ethereum/staking` },
      { name: 'twitter:title', content: `Staking | ${import.meta.env.VITE_BASE_TITLE}` },
      {
        name: 'twitter:description',
        content:
          'Exchange rate, APR, withdrawal queue and net ETH flow of Lido, ether.fi, cbETH and Rocket Pool, and validators restaked through EigenLayer.',
      },
      { name: 'twitter:image', content: `${import.meta.env.VITE_BASE_URL}/images/ethereum/staking.png` },
    ],
  }),
});
