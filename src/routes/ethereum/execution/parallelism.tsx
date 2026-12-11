import { createFileRoute } from '@tanstack/react-router';

import { IndexPage } from '@/pages/ethereum/execution/parallelism';
import { glamsterdamSearchSchema } from '@/utils/glamsterdam-search';

export const Route = createFileRoute('/ethereum/execution/parallelism')({
  component: IndexPage,
  validateSearch: glamsterdamSearchSchema,
  beforeLoad: () => ({
    getBreadcrumb: () => ({ label: 'Parallelism' }),
  }),
  head: () => ({
    meta: [
      { title: `Parallelism | ${import.meta.env.VITE_BASE_TITLE}` },
      {
        name: 'description',
        content:
          "How far Ethereum blocks could run in parallel since Glamsterdam's block access lists: the speedup ceiling set by each block's largest transaction, write-independent transactions, access list size against its cap and the most serial blocks.",
      },
      { property: 'og:url', content: `${import.meta.env.VITE_BASE_URL}/ethereum/execution/parallelism` },
      { property: 'og:type', content: 'website' },
      { property: 'og:title', content: `Parallelism | ${import.meta.env.VITE_BASE_TITLE}` },
      {
        property: 'og:description',
        content:
          "How far Ethereum blocks could run in parallel since Glamsterdam's block access lists: the speedup ceiling set by each block's largest transaction, write-independent transactions, access list size against its cap and the most serial blocks.",
      },
      {
        property: 'og:image',
        content: `${import.meta.env.VITE_BASE_URL}/images/ethereum/execution/parallelism.png`,
      },
      { name: 'twitter:url', content: `${import.meta.env.VITE_BASE_URL}/ethereum/execution/parallelism` },
      { name: 'twitter:title', content: `Parallelism | ${import.meta.env.VITE_BASE_TITLE}` },
      {
        name: 'twitter:description',
        content:
          "How far Ethereum blocks could run in parallel since Glamsterdam's block access lists: the speedup ceiling set by each block's largest transaction, write-independent transactions, access list size against its cap and the most serial blocks.",
      },
      {
        name: 'twitter:image',
        content: `${import.meta.env.VITE_BASE_URL}/images/ethereum/execution/parallelism.png`,
      },
    ],
  }),
});
