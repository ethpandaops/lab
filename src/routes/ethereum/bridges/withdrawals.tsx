import { createFileRoute } from '@tanstack/react-router';
import { createRedirect } from '@/utils/redirect';

/** The Bridges sections became tabs of /ethereum/bridges; the old link opens its tab with its filters */
export const Route = createFileRoute('/ethereum/bridges/withdrawals')(
  createRedirect('/ethereum/bridges', { tab: 'withdrawals' })
);
