import { createFileRoute } from '@tanstack/react-router';
import { BlsValidatorsPage } from '@/pages/ethereum/forks';

export const Route = createFileRoute('/ethereum/forks/0x00-validators')({
  component: BlsValidatorsPage,
  beforeLoad: () => ({
    getBreadcrumb: () => ({ label: '0x00 validators' }),
  }),
  head: () => ({
    meta: [
      { title: `0x00 validators | ${import.meta.env.VITE_BASE_TITLE}` },
      {
        name: 'description',
        content:
          'Validators with 0x00 credentials have no withdrawal address. See how many are left, how fast they convert and who holds them.',
      },
      { property: 'og:url', content: `${import.meta.env.VITE_BASE_URL}/ethereum/forks/0x00-validators` },
      { property: 'og:type', content: 'website' },
      { property: 'og:title', content: `0x00 validators | ${import.meta.env.VITE_BASE_TITLE}` },
      {
        property: 'og:description',
        content:
          'Validators with 0x00 credentials have no withdrawal address. See how many are left, how fast they convert and who holds them.',
      },
      { property: 'og:image', content: `${import.meta.env.VITE_BASE_URL}/images/ethereum/forks.png` },
      { name: 'twitter:url', content: `${import.meta.env.VITE_BASE_URL}/ethereum/forks/0x00-validators` },
      { name: 'twitter:title', content: `0x00 validators | ${import.meta.env.VITE_BASE_TITLE}` },
      {
        name: 'twitter:description',
        content:
          'Validators with 0x00 credentials have no withdrawal address. See how many are left, how fast they convert and who holds them.',
      },
      { name: 'twitter:image', content: `${import.meta.env.VITE_BASE_URL}/images/ethereum/forks.png` },
    ],
  }),
});
