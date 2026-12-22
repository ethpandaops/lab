import { createFileRoute } from '@tanstack/react-router';

import { IndexPage } from '@/pages/ethereum/consensus/validator-requests';
import { validatorRequestsSearchSchema } from '@/pages/ethereum/consensus/validator-requests/constants';

export const Route = createFileRoute('/ethereum/consensus/validator-requests')({
  component: IndexPage,
  validateSearch: validatorRequestsSearchSchema,
  beforeLoad: () => ({
    getBreadcrumb: () => ({ label: 'Validator Requests' }),
  }),
  head: () => ({
    meta: [
      { title: `Validator Requests | ${import.meta.env.VITE_BASE_TITLE}` },
      {
        name: 'description',
        content:
          'Ethereum deposits, withdrawals, exits and consolidations sent from the execution layer: how many took effect, why the rest did not, and who sent them.',
      },
      { property: 'og:url', content: `${import.meta.env.VITE_BASE_URL}/ethereum/consensus/validator-requests` },
      { property: 'og:type', content: 'website' },
      { property: 'og:title', content: `Validator Requests | ${import.meta.env.VITE_BASE_TITLE}` },
      {
        property: 'og:description',
        content:
          'Ethereum deposits, withdrawals, exits and consolidations sent from the execution layer: how many took effect, why the rest did not, and who sent them.',
      },
      {
        property: 'og:image',
        content: `${import.meta.env.VITE_BASE_URL}/images/ethereum/consensus/validator-requests.png`,
      },
      { name: 'twitter:url', content: `${import.meta.env.VITE_BASE_URL}/ethereum/consensus/validator-requests` },
      { name: 'twitter:title', content: `Validator Requests | ${import.meta.env.VITE_BASE_TITLE}` },
      {
        name: 'twitter:description',
        content:
          'Ethereum deposits, withdrawals, exits and consolidations sent from the execution layer: how many took effect, why the rest did not, and who sent them.',
      },
      {
        name: 'twitter:image',
        content: `${import.meta.env.VITE_BASE_URL}/images/ethereum/consensus/validator-requests.png`,
      },
    ],
  }),
});
