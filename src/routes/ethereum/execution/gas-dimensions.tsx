import { createFileRoute } from '@tanstack/react-router';

import { IndexPage } from '@/pages/ethereum/execution/gas-dimensions';
import { glamsterdamSearchSchema } from '@/utils/glamsterdam-search';

export const Route = createFileRoute('/ethereum/execution/gas-dimensions')({
  component: IndexPage,
  validateSearch: glamsterdamSearchSchema,
  beforeLoad: () => ({
    getBreadcrumb: () => ({ label: 'Gas Dimensions' }),
  }),
  head: () => ({
    meta: [
      { title: `Gas Dimensions | ${import.meta.env.VITE_BASE_TITLE}` },
      {
        name: 'description',
        content:
          "EIP-8037 execution gas and state gas per block since Glamsterdam, against the block's one gas target: blocks where state gas set gas used, the state growth state gas paid for against EIP-8037's 120 GiB a year, and the top state buyers.",
      },
      { property: 'og:url', content: `${import.meta.env.VITE_BASE_URL}/ethereum/execution/gas-dimensions` },
      { property: 'og:type', content: 'website' },
      { property: 'og:title', content: `Gas Dimensions | ${import.meta.env.VITE_BASE_TITLE}` },
      {
        property: 'og:description',
        content:
          "EIP-8037 execution gas and state gas per block since Glamsterdam, against the block's one gas target: blocks where state gas set gas used, the state growth state gas paid for against EIP-8037's 120 GiB a year, and the top state buyers.",
      },
      {
        property: 'og:image',
        content: `${import.meta.env.VITE_BASE_URL}/images/ethereum/execution/gas-dimensions.png`,
      },
      { name: 'twitter:url', content: `${import.meta.env.VITE_BASE_URL}/ethereum/execution/gas-dimensions` },
      { name: 'twitter:title', content: `Gas Dimensions | ${import.meta.env.VITE_BASE_TITLE}` },
      {
        name: 'twitter:description',
        content:
          "EIP-8037 execution gas and state gas per block since Glamsterdam, against the block's one gas target: blocks where state gas set gas used, the state growth state gas paid for against EIP-8037's 120 GiB a year, and the top state buyers.",
      },
      {
        name: 'twitter:image',
        content: `${import.meta.env.VITE_BASE_URL}/images/ethereum/execution/gas-dimensions.png`,
      },
    ],
  }),
});
