import { createFileRoute, redirect } from '@tanstack/react-router';

import { STAKING_TABS } from '@/pages/ethereum/staking/constants';

/**
 * The old per-page URLs, /ethereum/staking/overview, /<protocol> and /restaking, open that tab of /ethereum/staking,
 * keeping their query and anchor. An id that names no tab opens the overview.
 */
export const Route = createFileRoute('/ethereum/staking/$protocol')({
  beforeLoad: ({ params, search, location }) => {
    const tab = STAKING_TABS.find(t => t === params.protocol);
    throw redirect({ to: '/ethereum/staking', search: { ...search, tab }, hash: location.hash || undefined });
  },
});
