import { createFileRoute } from '@tanstack/react-router';

import { IndexPage } from '@/pages/ethereum/bridges';

const DESCRIPTION =
  'ETH each rollup bridge holds on Ethereum, its withdrawals and proofs, and changes to its contracts';

export const Route = createFileRoute('/ethereum/bridges/')({
  component: IndexPage,
  beforeLoad: () => ({
    getBreadcrumb: () => ({ show: false }),
  }),
  head: () => ({
    meta: [
      { title: `Bridges | ${import.meta.env.VITE_BASE_TITLE}` },
      { name: 'description', content: DESCRIPTION },
      { property: 'og:url', content: `${import.meta.env.VITE_BASE_URL}/ethereum/bridges` },
      { property: 'og:type', content: 'website' },
      { property: 'og:title', content: `Bridges | ${import.meta.env.VITE_BASE_TITLE}` },
      { property: 'og:description', content: DESCRIPTION },
      { property: 'og:image', content: `${import.meta.env.VITE_BASE_URL}/images/ethereum/bridges.png` },
      { name: 'twitter:url', content: `${import.meta.env.VITE_BASE_URL}/ethereum/bridges` },
      { name: 'twitter:title', content: `Bridges | ${import.meta.env.VITE_BASE_TITLE}` },
      { name: 'twitter:description', content: DESCRIPTION },
      { name: 'twitter:image', content: `${import.meta.env.VITE_BASE_URL}/images/ethereum/bridges.png` },
    ],
  }),
});
