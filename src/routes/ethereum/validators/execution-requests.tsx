import { createFileRoute } from '@tanstack/react-router';

import { IndexPage } from '@/pages/ethereum/validators/execution-requests';
import { executionRequestsSearchSchema } from '@/pages/ethereum/validators/execution-requests/constants';

export const Route = createFileRoute('/ethereum/validators/execution-requests')({
  component: IndexPage,
  validateSearch: executionRequestsSearchSchema,
  beforeLoad: () => ({
    getBreadcrumb: () => ({ label: 'Execution requests' }),
  }),
  head: () => ({
    meta: [
      { title: `Execution requests | ${import.meta.env.VITE_BASE_TITLE}` },
      {
        name: 'description',
        content:
          'Ethereum exit, partial withdrawal and consolidation requests from the execution layer: how many took effect, why the rest did not, and who sent them.',
      },
      { property: 'og:url', content: `${import.meta.env.VITE_BASE_URL}/ethereum/validators/execution-requests` },
      { property: 'og:type', content: 'website' },
      { property: 'og:title', content: `Execution requests | ${import.meta.env.VITE_BASE_TITLE}` },
      {
        property: 'og:description',
        content:
          'Ethereum exit, partial withdrawal and consolidation requests from the execution layer: how many took effect, why the rest did not, and who sent them.',
      },
      {
        property: 'og:image',
        content: `${import.meta.env.VITE_BASE_URL}/images/ethereum/validators/execution-requests.png`,
      },
      { name: 'twitter:url', content: `${import.meta.env.VITE_BASE_URL}/ethereum/validators/execution-requests` },
      { name: 'twitter:title', content: `Execution requests | ${import.meta.env.VITE_BASE_TITLE}` },
      {
        name: 'twitter:description',
        content:
          'Ethereum exit, partial withdrawal and consolidation requests from the execution layer: how many took effect, why the rest did not, and who sent them.',
      },
      {
        name: 'twitter:image',
        content: `${import.meta.env.VITE_BASE_URL}/images/ethereum/validators/execution-requests.png`,
      },
    ],
  }),
});
