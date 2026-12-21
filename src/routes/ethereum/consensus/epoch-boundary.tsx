import { createFileRoute } from '@tanstack/react-router';

import { IndexPage } from '@/pages/ethereum/consensus/epoch-boundary';
import { epochBoundarySearchSchema } from '@/pages/ethereum/consensus/epoch-boundary/constants';

const DESCRIPTION =
  'How often the first slot of an Ethereum epoch is missed, orphaned or left with an empty payload against the rest of the epoch, how late its blocks are first seen, and which entities account for it.';

export const Route = createFileRoute('/ethereum/consensus/epoch-boundary')({
  component: IndexPage,
  validateSearch: epochBoundarySearchSchema,
  beforeLoad: () => ({
    getBreadcrumb: () => ({ label: 'Epoch Boundary' }),
  }),
  head: () => ({
    meta: [
      { title: `Epoch Boundary | ${import.meta.env.VITE_BASE_TITLE}` },
      { name: 'description', content: DESCRIPTION },
      { property: 'og:url', content: `${import.meta.env.VITE_BASE_URL}/ethereum/consensus/epoch-boundary` },
      { property: 'og:type', content: 'website' },
      { property: 'og:title', content: `Epoch Boundary | ${import.meta.env.VITE_BASE_TITLE}` },
      { property: 'og:description', content: DESCRIPTION },
      {
        property: 'og:image',
        content: `${import.meta.env.VITE_BASE_URL}/images/ethereum/consensus/epoch-boundary.png`,
      },
      { name: 'twitter:url', content: `${import.meta.env.VITE_BASE_URL}/ethereum/consensus/epoch-boundary` },
      { name: 'twitter:title', content: `Epoch Boundary | ${import.meta.env.VITE_BASE_TITLE}` },
      { name: 'twitter:description', content: DESCRIPTION },
      {
        name: 'twitter:image',
        content: `${import.meta.env.VITE_BASE_URL}/images/ethereum/consensus/epoch-boundary.png`,
      },
    ],
  }),
});
