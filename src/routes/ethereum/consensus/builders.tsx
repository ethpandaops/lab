import { createFileRoute } from '@tanstack/react-router';

import { IndexPage } from '@/pages/ethereum/consensus/builders';
import { glamsterdamSearchSchema } from '@/utils/glamsterdam-search';

export const Route = createFileRoute('/ethereum/consensus/builders')({
  component: IndexPage,
  validateSearch: glamsterdamSearchSchema,
  beforeLoad: () => ({
    getBreadcrumb: () => ({ label: 'Builders' }),
  }),
  head: () => ({
    meta: [
      { title: `Builders | ${import.meta.env.VITE_BASE_TITLE}` },
      {
        name: 'description',
        content:
          "Ethereum block builders since enshrined proposer-builder separation: blocks won by builder, bids paid to proposers, withheld payloads, the builder registry and each builder's ledger.",
      },
      { property: 'og:url', content: `${import.meta.env.VITE_BASE_URL}/ethereum/consensus/builders` },
      { property: 'og:type', content: 'website' },
      { property: 'og:title', content: `Builders | ${import.meta.env.VITE_BASE_TITLE}` },
      {
        property: 'og:description',
        content:
          "Ethereum block builders since enshrined proposer-builder separation: blocks won by builder, bids paid to proposers, withheld payloads, the builder registry and each builder's ledger.",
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
          "Ethereum block builders since enshrined proposer-builder separation: blocks won by builder, bids paid to proposers, withheld payloads, the builder registry and each builder's ledger.",
      },
      {
        name: 'twitter:image',
        content: `${import.meta.env.VITE_BASE_URL}/images/ethereum/consensus/builders.png`,
      },
    ],
  }),
});
