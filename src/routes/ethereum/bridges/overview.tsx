import { createFileRoute } from '@tanstack/react-router';
import { IndexPage } from '@/pages/ethereum/bridges/overview';

export const Route = createFileRoute('/ethereum/bridges/overview')({
  component: IndexPage,
  beforeLoad: () => ({
    getBreadcrumb: () => ({ label: 'Overview' }),
  }),
  head: () => ({
    meta: [
      { title: `Bridges | ${import.meta.env.VITE_BASE_TITLE}` },
      {
        name: 'description',
        content:
          'ETH held on Ethereum by each bridge, how often each posts proofs, and how long withdrawals take from proof to finalized',
      },
      { property: 'og:url', content: `${import.meta.env.VITE_BASE_URL}/ethereum/bridges/overview` },
      { property: 'og:type', content: 'website' },
      { property: 'og:title', content: `Bridges | ${import.meta.env.VITE_BASE_TITLE}` },
      {
        property: 'og:description',
        content:
          'ETH held on Ethereum by each bridge, how often each posts proofs, and how long withdrawals take from proof to finalized',
      },
      { property: 'og:image', content: `${import.meta.env.VITE_BASE_URL}/images/ethereum/bridges/overview.png` },
      { name: 'twitter:url', content: `${import.meta.env.VITE_BASE_URL}/ethereum/bridges/overview` },
      { name: 'twitter:title', content: `Bridges | ${import.meta.env.VITE_BASE_TITLE}` },
      {
        name: 'twitter:description',
        content:
          'ETH held on Ethereum by each bridge, how often each posts proofs, and how long withdrawals take from proof to finalized',
      },
      { name: 'twitter:image', content: `${import.meta.env.VITE_BASE_URL}/images/ethereum/bridges/overview.png` },
    ],
  }),
});
