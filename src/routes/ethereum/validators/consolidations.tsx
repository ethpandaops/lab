import { createFileRoute } from '@tanstack/react-router';

import { IndexPage } from '@/pages/ethereum/validators/consolidations';
import { consolidationsSearchSchema } from '@/pages/ethereum/validators/consolidations/constants';

export const Route = createFileRoute('/ethereum/validators/consolidations')({
  component: IndexPage,
  validateSearch: consolidationsSearchSchema,
  beforeLoad: () => ({
    getBreadcrumb: () => ({ label: 'Consolidations' }),
  }),
  head: () => ({
    meta: [
      { title: `Consolidations | ${import.meta.env.VITE_BASE_TITLE}` },
      {
        name: 'description',
        content:
          'Ethereum validators consolidating onto compounding (0x02) credentials: daily consolidations against the churn limit, queue waits and every entity by credential type.',
      },
      { property: 'og:url', content: `${import.meta.env.VITE_BASE_URL}/ethereum/validators/consolidations` },
      { property: 'og:type', content: 'website' },
      { property: 'og:title', content: `Consolidations | ${import.meta.env.VITE_BASE_TITLE}` },
      {
        property: 'og:description',
        content:
          'Ethereum validators consolidating onto compounding (0x02) credentials: daily consolidations against the churn limit, queue waits and every entity by credential type.',
      },
      {
        property: 'og:image',
        content: `${import.meta.env.VITE_BASE_URL}/images/ethereum/validators/consolidations.png`,
      },
      { name: 'twitter:url', content: `${import.meta.env.VITE_BASE_URL}/ethereum/validators/consolidations` },
      { name: 'twitter:title', content: `Consolidations | ${import.meta.env.VITE_BASE_TITLE}` },
      {
        name: 'twitter:description',
        content:
          'Ethereum validators consolidating onto compounding (0x02) credentials: daily consolidations against the churn limit, queue waits and every entity by credential type.',
      },
      {
        name: 'twitter:image',
        content: `${import.meta.env.VITE_BASE_URL}/images/ethereum/validators/consolidations.png`,
      },
    ],
  }),
});
