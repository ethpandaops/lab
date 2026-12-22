import { createFileRoute } from '@tanstack/react-router';
import { IndexPage } from '@/pages/ethereum/execution/state-growth';
import { glamsterdamSearchSchema } from '@/utils/glamsterdam-search';

export const Route = createFileRoute('/ethereum/execution/state-growth')({
  component: IndexPage,
  validateSearch: glamsterdamSearchSchema,
  beforeLoad: () => ({
    getBreadcrumb: () => ({ label: 'State Growth', clickable: false }),
  }),
  head: () => ({
    meta: [
      { title: `State Growth | ${import.meta.env.VITE_BASE_TITLE}` },
      {
        name: 'description',
        content:
          "How big Ethereum's state is and how fast it grows: accounts, storage and contract code over time, and what state gas paid for since Glamsterdam",
      },
      { property: 'og:url', content: `${import.meta.env.VITE_BASE_URL}/ethereum/execution/state-growth` },
      { property: 'og:type', content: 'website' },
      { property: 'og:title', content: `State Growth | ${import.meta.env.VITE_BASE_TITLE}` },
      {
        property: 'og:description',
        content:
          "How big Ethereum's state is and how fast it grows: accounts, storage and contract code over time, and what state gas paid for since Glamsterdam",
      },
      {
        property: 'og:image',
        content: `${import.meta.env.VITE_BASE_URL}/images/ethereum/execution/state-growth.png`,
      },
      { name: 'twitter:url', content: `${import.meta.env.VITE_BASE_URL}/ethereum/execution/state-growth` },
      { name: 'twitter:title', content: `State Growth | ${import.meta.env.VITE_BASE_TITLE}` },
      {
        name: 'twitter:description',
        content:
          "How big Ethereum's state is and how fast it grows: accounts, storage and contract code over time, and what state gas paid for since Glamsterdam",
      },
      {
        name: 'twitter:image',
        content: `${import.meta.env.VITE_BASE_URL}/images/ethereum/execution/state-growth.png`,
      },
    ],
  }),
});
