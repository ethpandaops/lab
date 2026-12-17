import { createFileRoute } from '@tanstack/react-router';
import { IndexPage } from '@/pages/ethereum/bridges/changes';
import { changesSearchSchema } from '@/pages/ethereum/bridges/constants';

export const Route = createFileRoute('/ethereum/bridges/changes')({
  component: IndexPage,
  validateSearch: changesSearchSchema,
  beforeLoad: () => ({
    getBreadcrumb: () => ({ label: 'Changes' }),
  }),
  head: () => ({
    meta: [
      { title: `Bridge Contract Changes | ${import.meta.env.VITE_BASE_TITLE}` },
      {
        name: 'description',
        content: 'Upgrades, owner and admin changes, pauses and config changes on rollup bridge contracts',
      },
      { property: 'og:url', content: `${import.meta.env.VITE_BASE_URL}/ethereum/bridges/changes` },
      { property: 'og:type', content: 'website' },
      { property: 'og:title', content: `Bridge Contract Changes | ${import.meta.env.VITE_BASE_TITLE}` },
      {
        property: 'og:description',
        content: 'Upgrades, owner and admin changes, pauses and config changes on rollup bridge contracts',
      },
      { property: 'og:image', content: `${import.meta.env.VITE_BASE_URL}/images/ethereum/bridges/changes.png` },
      { name: 'twitter:url', content: `${import.meta.env.VITE_BASE_URL}/ethereum/bridges/changes` },
      { name: 'twitter:title', content: `Bridge Contract Changes | ${import.meta.env.VITE_BASE_TITLE}` },
      {
        name: 'twitter:description',
        content: 'Upgrades, owner and admin changes, pauses and config changes on rollup bridge contracts',
      },
      { name: 'twitter:image', content: `${import.meta.env.VITE_BASE_URL}/images/ethereum/bridges/changes.png` },
    ],
  }),
});
