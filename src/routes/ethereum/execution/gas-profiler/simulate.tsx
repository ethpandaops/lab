import type { JSX } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { useNetwork } from '@/hooks/useNetwork';
import { SimulatePage } from '@/pages/ethereum/execution/gas-profiler/SimulatePage';
import { gasProfilerSimulateSearchSchema } from '@/pages/ethereum/execution/gas-profiler/SimulatePage.types';

/** A simulation belongs to the network it ran on, so a switch starts the page over */
function SimulateForNetwork(): JSX.Element {
  const { currentNetwork } = useNetwork();
  return <SimulatePage key={currentNetwork?.name} />;
}

export const Route = createFileRoute('/ethereum/execution/gas-profiler/simulate')({
  component: SimulateForNetwork,
  validateSearch: gasProfilerSimulateSearchSchema,
  beforeLoad: () => ({
    getBreadcrumb: () => ({ label: 'Simulate' }),
  }),
  head: () => ({
    meta: [
      { title: `Gas Repricing Simulator | ${import.meta.env.VITE_BASE_TITLE}` },
      {
        name: 'description',
        content:
          'Simulate how gas repricing would affect historical Ethereum blocks. Test EIP proposals and custom gas schedules.',
      },
      { property: 'og:url', content: `${import.meta.env.VITE_BASE_URL}/ethereum/execution/gas-profiler/simulate` },
      { property: 'og:type', content: 'website' },
      { property: 'og:title', content: `Gas Repricing Simulator | ${import.meta.env.VITE_BASE_TITLE}` },
      {
        property: 'og:description',
        content:
          'Simulate how gas repricing would affect historical Ethereum blocks. Test EIP proposals and custom gas schedules.',
      },
      {
        property: 'og:image',
        content: `${import.meta.env.VITE_BASE_URL}/images/ethereum/gas-profiling.png`,
      },
      { name: 'twitter:url', content: `${import.meta.env.VITE_BASE_URL}/ethereum/execution/gas-profiler/simulate` },
      { name: 'twitter:title', content: `Gas Repricing Simulator | ${import.meta.env.VITE_BASE_TITLE}` },
      {
        name: 'twitter:description',
        content:
          'Simulate how gas repricing would affect historical Ethereum blocks. Test EIP proposals and custom gas schedules.',
      },
      {
        name: 'twitter:image',
        content: `${import.meta.env.VITE_BASE_URL}/images/ethereum/gas-profiling.png`,
      },
    ],
  }),
});
