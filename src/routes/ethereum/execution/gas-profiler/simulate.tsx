import { createFileRoute, redirect } from '@tanstack/react-router';

/** Simulate is retired; its links open Gas Profiler on the same network. */
export const Route = createFileRoute('/ethereum/execution/gas-profiler/simulate')({
  beforeLoad: () => {
    throw redirect({ to: '/ethereum/execution/gas-profiler', replace: true });
  },
});
