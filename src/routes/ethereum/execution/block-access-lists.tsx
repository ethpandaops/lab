import { createFileRoute } from '@tanstack/react-router';

import { IndexPage } from '@/pages/ethereum/execution/block-access-lists';
import { blockAccessListsSearchSchema } from '@/pages/ethereum/execution/block-access-lists/constants';

export const Route = createFileRoute('/ethereum/execution/block-access-lists')({
  component: IndexPage,
  validateSearch: blockAccessListsSearchSchema,
  beforeLoad: () => ({
    getBreadcrumb: () => ({ label: 'Block Access Lists' }),
  }),
  head: () => ({
    meta: [
      { title: `Block Access Lists | ${import.meta.env.VITE_BASE_TITLE}` },
      {
        name: 'description',
        content:
          "What each Ethereum block's access list (EIP-7928) holds against its cap since Glamsterdam, how far it lets clients run the block in parallel, and how often transactions overlap.",
      },
      { property: 'og:url', content: `${import.meta.env.VITE_BASE_URL}/ethereum/execution/block-access-lists` },
      { property: 'og:type', content: 'website' },
      { property: 'og:title', content: `Block Access Lists | ${import.meta.env.VITE_BASE_TITLE}` },
      {
        property: 'og:description',
        content:
          "What each Ethereum block's access list (EIP-7928) holds against its cap since Glamsterdam, how far it lets clients run the block in parallel, and how often transactions overlap.",
      },
      {
        property: 'og:image',
        content: `${import.meta.env.VITE_BASE_URL}/images/ethereum/execution/block-access-lists.png`,
      },
      { name: 'twitter:url', content: `${import.meta.env.VITE_BASE_URL}/ethereum/execution/block-access-lists` },
      { name: 'twitter:title', content: `Block Access Lists | ${import.meta.env.VITE_BASE_TITLE}` },
      {
        name: 'twitter:description',
        content:
          "What each Ethereum block's access list (EIP-7928) holds against its cap since Glamsterdam, how far it lets clients run the block in parallel, and how often transactions overlap.",
      },
      {
        name: 'twitter:image',
        content: `${import.meta.env.VITE_BASE_URL}/images/ethereum/execution/block-access-lists.png`,
      },
    ],
  }),
});
