import { createFileRoute } from '@tanstack/react-router';

import { IndexPage } from '@/pages/ethereum/consensus/builders';
import { buildersSearchSchema } from '@/pages/ethereum/consensus/builders/constants';

export const Route = createFileRoute('/ethereum/consensus/builders')({
  component: IndexPage,
  validateSearch: buildersSearchSchema,
  beforeLoad: () => ({
    getBreadcrumb: () => ({ label: 'Builders' }),
  }),
  head: () => ({
    meta: [
      { title: `Builders | ${import.meta.env.VITE_BASE_TITLE}` },
      {
        name: 'description',
        content:
          "Ethereum block builders since enshrined proposer-builder separation: blocks won by operator, bids paid to proposers, builder deposits and balance, the builder registry and each operator's ledger with its Empty slots.",
      },
      { property: 'og:url', content: `${import.meta.env.VITE_BASE_URL}/ethereum/consensus/builders` },
      { property: 'og:type', content: 'website' },
      { property: 'og:title', content: `Builders | ${import.meta.env.VITE_BASE_TITLE}` },
      {
        property: 'og:description',
        content:
          "Ethereum block builders since enshrined proposer-builder separation: blocks won by operator, bids paid to proposers, builder deposits and balance, the builder registry and each operator's ledger with its Empty slots.",
      },
      {
        property: 'og:image',
        content: `${import.meta.env.VITE_BASE_URL}/images/ethereum/consensus/builders.png`,
      },
      { name: 'twitter:url', content: `${import.meta.env.VITE_BASE_URL}/ethereum/consensus/builders` },
      { name: 'twitter:title', content: `Builders | ${import.meta.env.VITE_BASE_TITLE}` },
      {
        name: 'twitter:description',
        content:
          "Ethereum block builders since enshrined proposer-builder separation: blocks won by operator, bids paid to proposers, builder deposits and balance, the builder registry and each operator's ledger with its Empty slots.",
      },
      {
        name: 'twitter:image',
        content: `${import.meta.env.VITE_BASE_URL}/images/ethereum/consensus/builders.png`,
      },
    ],
  }),
});
