import { createFileRoute } from '@tanstack/react-router';

import { IndexPage } from '@/pages/ethereum/execution/repricing';
import { repricingSearchSchema } from '@/pages/ethereum/execution/repricing/constants';

export const Route = createFileRoute('/ethereum/execution/repricing')({
  component: IndexPage,
  validateSearch: repricingSearchSchema,
  beforeLoad: () => ({
    getBreadcrumb: () => ({ label: 'Repricing Watch' }),
  }),
  head: () => ({
    meta: [
      { title: `Repricing Watch | ${import.meta.env.VITE_BASE_TITLE}` },
      {
        name: 'description',
        content:
          'Transactions that fail or run out of gas since Glamsterdam repriced gas, observed on chain: daily failed and out-of-gas rates, 21,000-gas transactions that fail and the recipients behind them.',
      },
      { property: 'og:url', content: `${import.meta.env.VITE_BASE_URL}/ethereum/execution/repricing` },
      { property: 'og:type', content: 'website' },
      { property: 'og:title', content: `Repricing Watch | ${import.meta.env.VITE_BASE_TITLE}` },
      {
        property: 'og:description',
        content:
          'Transactions that fail or run out of gas since Glamsterdam repriced gas, observed on chain: daily failed and out-of-gas rates, 21,000-gas transactions that fail and the recipients behind them.',
      },
      {
        property: 'og:image',
        content: `${import.meta.env.VITE_BASE_URL}/images/ethereum/execution/repricing.png`,
      },
      { name: 'twitter:url', content: `${import.meta.env.VITE_BASE_URL}/ethereum/execution/repricing` },
      { name: 'twitter:title', content: `Repricing Watch | ${import.meta.env.VITE_BASE_TITLE}` },
      {
        name: 'twitter:description',
        content:
          'Transactions that fail or run out of gas since Glamsterdam repriced gas, observed on chain: daily failed and out-of-gas rates, 21,000-gas transactions that fail and the recipients behind them.',
      },
      {
        name: 'twitter:image',
        content: `${import.meta.env.VITE_BASE_URL}/images/ethereum/execution/repricing.png`,
      },
    ],
  }),
});
