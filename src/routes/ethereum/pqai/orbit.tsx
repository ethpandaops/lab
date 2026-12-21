import { createFileRoute } from '@tanstack/react-router';

import { IndexPage } from '@/pages/ethereum/pqai/orbit';
import { orbitSearchSchema } from '@/pages/ethereum/pqai/orbit/constants';

export const Route = createFileRoute('/ethereum/pqai/orbit')({
  component: IndexPage,
  validateSearch: orbitSearchSchema,
  beforeLoad: () => ({
    getBreadcrumb: () => ({ label: 'Orbit' }),
  }),
  head: () => ({
    meta: [
      { title: `Orbit | ${import.meta.env.VITE_BASE_TITLE}` },
      {
        name: 'description',
        content:
          'Who holds the PQ-Orbit core that would finalize Ethereum, how many holders it takes to pass a third, half and two thirds of it, and how the proposed merges would change that.',
      },
      { property: 'og:url', content: `${import.meta.env.VITE_BASE_URL}/ethereum/pqai/orbit` },
      { property: 'og:type', content: 'website' },
      { property: 'og:title', content: `Orbit | ${import.meta.env.VITE_BASE_TITLE}` },
      {
        property: 'og:description',
        content:
          'Who holds the PQ-Orbit core that would finalize Ethereum, how many holders it takes to pass a third, half and two thirds of it, and how the proposed merges would change that.',
      },
      { property: 'og:image', content: `${import.meta.env.VITE_BASE_URL}/images/ethereum/pqai/orbit.png` },
      { name: 'twitter:url', content: `${import.meta.env.VITE_BASE_URL}/ethereum/pqai/orbit` },
      { name: 'twitter:title', content: `Orbit | ${import.meta.env.VITE_BASE_TITLE}` },
      {
        name: 'twitter:description',
        content:
          'Who holds the PQ-Orbit core that would finalize Ethereum, how many holders it takes to pass a third, half and two thirds of it, and how the proposed merges would change that.',
      },
      { name: 'twitter:image', content: `${import.meta.env.VITE_BASE_URL}/images/ethereum/pqai/orbit.png` },
    ],
  }),
});
