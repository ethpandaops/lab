import { createFileRoute } from '@tanstack/react-router';

import { IndexPage } from '@/pages/ethereum/consensus/epoch-boundary';
import { epochBoundarySearchSchema } from '@/pages/ethereum/consensus/epoch-boundary/constants';

export const Route = createFileRoute('/ethereum/consensus/epoch-boundary')({
  component: IndexPage,
  validateSearch: epochBoundarySearchSchema,
  beforeLoad: () => ({
    getBreadcrumb: () => ({ label: 'Epoch Boundary' }),
  }),
  head: () => ({
    meta: [
      { title: `Epoch Boundary | ${import.meta.env.VITE_BASE_TITLE}` },
      {
        name: 'description',
        content:
          'How often the first slot of an Ethereum epoch is missed, orphaned or lands without its payload against the rest of the epoch, where it loses time, and which operators and builders account for it.',
      },
      { property: 'og:url', content: `${import.meta.env.VITE_BASE_URL}/ethereum/consensus/epoch-boundary` },
      { property: 'og:type', content: 'website' },
      { property: 'og:title', content: `Epoch Boundary | ${import.meta.env.VITE_BASE_TITLE}` },
      {
        property: 'og:description',
        content:
          'How often the first slot of an Ethereum epoch is missed, orphaned or lands without its payload against the rest of the epoch, where it loses time, and which operators and builders account for it.',
      },
      {
        property: 'og:image',
        content: `${import.meta.env.VITE_BASE_URL}/images/ethereum/consensus/epoch-boundary.png`,
      },
      { name: 'twitter:url', content: `${import.meta.env.VITE_BASE_URL}/ethereum/consensus/epoch-boundary` },
      { name: 'twitter:title', content: `Epoch Boundary | ${import.meta.env.VITE_BASE_TITLE}` },
      {
        name: 'twitter:description',
        content:
          'How often the first slot of an Ethereum epoch is missed, orphaned or lands without its payload against the rest of the epoch, where it loses time, and which operators and builders account for it.',
      },
      {
        name: 'twitter:image',
        content: `${import.meta.env.VITE_BASE_URL}/images/ethereum/consensus/epoch-boundary.png`,
      },
    ],
  }),
});
