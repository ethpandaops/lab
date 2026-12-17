import { createFileRoute, redirect } from '@tanstack/react-router';

import type { ChangeGroup } from '@/pages/ethereum/bridges/constants';

/** The change group each kind of the old Changes page's `type` filter falls in */
const TYPE_GROUPS: Record<string, ChangeGroup> = {
  upgrade: 'upgrades',
  custody: 'control',
  owner: 'control',
  admin: 'control',
  permission: 'control',
  pause: 'pauses',
  unpause: 'pauses',
  verifier: 'proof',
  game_type: 'proof',
  dvn_config: 'proof',
  config: 'setup',
  initialize: 'setup',
  app_settings: 'apps',
};

/** The Changes page became a tab of /ethereum/bridges; an old link opens it with its filters, its kind as a group */
export const Route = createFileRoute('/ethereum/bridges/changes')({
  beforeLoad: ({ search }) => {
    const { type, ...rest } = search as Record<string, unknown>;
    const kinds = typeof type === 'string' ? TYPE_GROUPS[type] : undefined;
    throw redirect({
      to: '/ethereum/bridges',
      search: { ...rest, tab: 'changes', ...(kinds ? { kinds } : {}) },
      hash: true,
    });
  },
});
