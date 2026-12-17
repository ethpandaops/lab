import { createFileRoute } from '@tanstack/react-router';
import { IndexPage } from '@/pages/ethereum/bridges/withdrawals';

export const Route = createFileRoute('/ethereum/bridges/withdrawals')({
  component: IndexPage,
  beforeLoad: () => ({
    getBreadcrumb: () => ({ label: 'Withdrawals' }),
  }),
  head: () => ({
    meta: [
      { title: `Bridge Withdrawals | ${import.meta.env.VITE_BASE_TITLE}` },
      {
        name: 'description',
        content:
          'Rollup withdrawals to Ethereum: daily counts, time to finalize, and open ones with no matching L2 message or waiting on their owner',
      },
      { property: 'og:url', content: `${import.meta.env.VITE_BASE_URL}/ethereum/bridges/withdrawals` },
      { property: 'og:type', content: 'website' },
      { property: 'og:title', content: `Bridge Withdrawals | ${import.meta.env.VITE_BASE_TITLE}` },
      {
        property: 'og:description',
        content:
          'Rollup withdrawals to Ethereum: daily counts, time to finalize, and open ones with no matching L2 message or waiting on their owner',
      },
      { property: 'og:image', content: `${import.meta.env.VITE_BASE_URL}/images/ethereum/bridges/withdrawals.png` },
      { name: 'twitter:url', content: `${import.meta.env.VITE_BASE_URL}/ethereum/bridges/withdrawals` },
      { name: 'twitter:title', content: `Bridge Withdrawals | ${import.meta.env.VITE_BASE_TITLE}` },
      {
        name: 'twitter:description',
        content:
          'Rollup withdrawals to Ethereum: daily counts, time to finalize, and open ones with no matching L2 message or waiting on their owner',
      },
      { name: 'twitter:image', content: `${import.meta.env.VITE_BASE_URL}/images/ethereum/bridges/withdrawals.png` },
    ],
  }),
});
