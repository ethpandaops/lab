import { createFileRoute } from '@tanstack/react-router';

import { IndexPage } from '@/pages/ethereum/pqai/bunker-mode';
import { bunkerSearchSchema } from '@/pages/ethereum/pqai/bunker-mode/constants';

export const Route = createFileRoute('/ethereum/pqai/bunker-mode')({
  component: IndexPage,
  validateSearch: bunkerSearchSchema,
  beforeLoad: () => ({
    getBreadcrumb: () => ({ label: 'Bunker Mode' }),
  }),
  head: () => ({
    meta: [
      { title: `Bunker mode | ${import.meta.env.VITE_BASE_TITLE}` },
      {
        name: 'description',
        content:
          'Whether large Ethereum holders are moving ETH into addresses that have never signed, whose public keys stay hidden, and how fast they moved after the news.',
      },
      { property: 'og:url', content: `${import.meta.env.VITE_BASE_URL}/ethereum/pqai/bunker-mode` },
      { property: 'og:type', content: 'website' },
      { property: 'og:title', content: `Bunker mode | ${import.meta.env.VITE_BASE_TITLE}` },
      {
        property: 'og:description',
        content:
          'Whether large Ethereum holders are moving ETH into addresses that have never signed, whose public keys stay hidden, and how fast they moved after the news.',
      },
      {
        property: 'og:image',
        content: `${import.meta.env.VITE_BASE_URL}/images/ethereum/pqai/bunker-mode.png`,
      },
      { name: 'twitter:url', content: `${import.meta.env.VITE_BASE_URL}/ethereum/pqai/bunker-mode` },
      { name: 'twitter:title', content: `Bunker mode | ${import.meta.env.VITE_BASE_TITLE}` },
      {
        name: 'twitter:description',
        content:
          'Whether large Ethereum holders are moving ETH into addresses that have never signed, whose public keys stay hidden, and how fast they moved after the news.',
      },
      {
        name: 'twitter:image',
        content: `${import.meta.env.VITE_BASE_URL}/images/ethereum/pqai/bunker-mode.png`,
      },
    ],
  }),
});
