import { createFileRoute, redirect } from '@tanstack/react-router';

import { TYPE_GROUPS } from '@/pages/ethereum/bridges/changes/utils/changes';

/** The Changes page became a tab of /ethereum/bridges; an old link opens it with its filters, its kind as a group */
export const Route = createFileRoute('/ethereum/bridges/changes')({
  beforeLoad: ({ search }) => {
    const { type, ...rest } = search as Record<string, unknown>;
    const kinds =
      typeof type === 'string' && Object.hasOwn(TYPE_GROUPS, type)
        ? TYPE_GROUPS[type as keyof typeof TYPE_GROUPS]
        : undefined;
    throw redirect({
      to: '/ethereum/bridges',
      search: { ...rest, tab: 'changes', ...(kinds ? { kinds } : {}) },
      hash: true,
    });
  },
});
