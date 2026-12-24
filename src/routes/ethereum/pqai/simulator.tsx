import { createFileRoute } from '@tanstack/react-router';

import { IndexPage } from '@/pages/ethereum/pqai/simulator';
import { simulatorSearchSchema } from '@/pages/ethereum/pqai/simulator/utils/search';

export const Route = createFileRoute('/ethereum/pqai/simulator')({
  component: IndexPage,
  validateSearch: simulatorSearchSchema,
  beforeLoad: () => ({
    getBreadcrumb: () => ({ label: 'Simulator', parent: { label: 'Orbit', path: '/ethereum/pqai/orbit' } }),
  }),
  head: () => ({
    meta: [
      { title: `Orbit Simulator | ${import.meta.env.VITE_BASE_TITLE}` },
      {
        name: 'description',
        content:
          'Choose who merges their validators at the PQ-Orbit fork and see who ends up holding the core, how many holders it takes to stop finality, and what reverting it would cost.',
      },
      { property: 'og:url', content: `${import.meta.env.VITE_BASE_URL}/ethereum/pqai/simulator` },
      { property: 'og:type', content: 'website' },
      { property: 'og:title', content: `Orbit Simulator | ${import.meta.env.VITE_BASE_TITLE}` },
      {
        property: 'og:description',
        content:
          'Choose who merges their validators at the PQ-Orbit fork and see who ends up holding the core, how many holders it takes to stop finality, and what reverting it would cost.',
      },
      { property: 'og:image', content: `${import.meta.env.VITE_BASE_URL}/images/ethereum/pqai/simulator.png` },
      { name: 'twitter:url', content: `${import.meta.env.VITE_BASE_URL}/ethereum/pqai/simulator` },
      { name: 'twitter:title', content: `Orbit Simulator | ${import.meta.env.VITE_BASE_TITLE}` },
      {
        name: 'twitter:description',
        content:
          'Choose who merges their validators at the PQ-Orbit fork and see who ends up holding the core, how many holders it takes to stop finality, and what reverting it would cost.',
      },
      { name: 'twitter:image', content: `${import.meta.env.VITE_BASE_URL}/images/ethereum/pqai/simulator.png` },
    ],
  }),
});
