import { createFileRoute } from '@tanstack/react-router';
import { IndexPage } from '@/pages/ethereum/bridges/proofs';

export const Route = createFileRoute('/ethereum/bridges/proofs')({
  component: IndexPage,
  beforeLoad: () => ({
    getBreadcrumb: () => ({ label: 'Proofs' }),
  }),
  head: () => ({
    meta: [
      { title: `Bridge Proofs | ${import.meta.env.VITE_BASE_TITLE}` },
      {
        name: 'description',
        content:
          'Dispute games, assertions and batch proofs that secure each rollup bridge, LayerZero messages into Ethereum, and proof verifier calls',
      },
      { property: 'og:url', content: `${import.meta.env.VITE_BASE_URL}/ethereum/bridges/proofs` },
      { property: 'og:type', content: 'website' },
      { property: 'og:title', content: `Bridge Proofs | ${import.meta.env.VITE_BASE_TITLE}` },
      {
        property: 'og:description',
        content:
          'Dispute games, assertions and batch proofs that secure each rollup bridge, LayerZero messages into Ethereum, and proof verifier calls',
      },
      { property: 'og:image', content: `${import.meta.env.VITE_BASE_URL}/images/ethereum/bridges/proofs.png` },
      { name: 'twitter:url', content: `${import.meta.env.VITE_BASE_URL}/ethereum/bridges/proofs` },
      { name: 'twitter:title', content: `Bridge Proofs | ${import.meta.env.VITE_BASE_TITLE}` },
      {
        name: 'twitter:description',
        content:
          'Dispute games, assertions and batch proofs that secure each rollup bridge, LayerZero messages into Ethereum, and proof verifier calls',
      },
      { name: 'twitter:image', content: `${import.meta.env.VITE_BASE_URL}/images/ethereum/bridges/proofs.png` },
    ],
  }),
});
