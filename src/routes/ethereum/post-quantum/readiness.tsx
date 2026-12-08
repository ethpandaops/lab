import { createFileRoute } from '@tanstack/react-router';

import { IndexPage } from '@/pages/ethereum/post-quantum/readiness';
import { readinessSearchSchema } from '@/pages/ethereum/post-quantum/readiness/constants';

export const Route = createFileRoute('/ethereum/post-quantum/readiness')({
  component: IndexPage,
  validateSearch: readinessSearchSchema,
  beforeLoad: () => ({
    getBreadcrumb: () => ({ label: 'Readiness' }),
  }),
  head: () => ({
    meta: [
      { title: `Post-quantum readiness | ${import.meta.env.VITE_BASE_TITLE}` },
      {
        name: 'description',
        content:
          'How much Ethereum stake sits on compounding credentials and can register a post-quantum key, when the rest could get there, and who holds it.',
      },
      { property: 'og:url', content: `${import.meta.env.VITE_BASE_URL}/ethereum/post-quantum/readiness` },
      { property: 'og:type', content: 'website' },
      { property: 'og:title', content: `Post-quantum readiness | ${import.meta.env.VITE_BASE_TITLE}` },
      {
        property: 'og:description',
        content:
          'How much Ethereum stake sits on compounding credentials and can register a post-quantum key, when the rest could get there, and who holds it.',
      },
      {
        property: 'og:image',
        content: `${import.meta.env.VITE_BASE_URL}/images/ethereum/post-quantum/readiness.png`,
      },
      { name: 'twitter:url', content: `${import.meta.env.VITE_BASE_URL}/ethereum/post-quantum/readiness` },
      { name: 'twitter:title', content: `Post-quantum readiness | ${import.meta.env.VITE_BASE_TITLE}` },
      {
        name: 'twitter:description',
        content:
          'How much Ethereum stake sits on compounding credentials and can register a post-quantum key, when the rest could get there, and who holds it.',
      },
      {
        name: 'twitter:image',
        content: `${import.meta.env.VITE_BASE_URL}/images/ethereum/post-quantum/readiness.png`,
      },
    ],
  }),
});
