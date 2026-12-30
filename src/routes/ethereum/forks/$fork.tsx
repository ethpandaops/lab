import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';
import { DetailPage } from '@/pages/ethereum/forks';

const forkSearchSchema = z.object({
  /** What a required release's page counts: blocks, unless it says nodes */
  view: z.enum(['nodes']).optional().catch(undefined),
});

/**
 * Format a fork slug for display in breadcrumbs.
 * Handles regular forks (pectra -> Pectra), BPOs (bpo1 -> BPO 1) and EIPs (eip-8560 -> EIP-8560)
 */
function formatForkLabel(slug: string): string {
  // Handle BPO slugs (bpo1, bpo2, etc.)
  const bpoMatch = slug.match(/^bpo(\d+)$/i);
  if (bpoMatch) {
    return `BPO ${bpoMatch[1]}`;
  }
  if (/^eip-\d+$/i.test(slug)) {
    return slug.toUpperCase();
  }
  // Regular fork: capitalize first letter
  return slug.charAt(0).toUpperCase() + slug.slice(1);
}

export const Route = createFileRoute('/ethereum/forks/$fork')({
  component: DetailPage,
  validateSearch: forkSearchSchema,
  beforeLoad: ({ params }) => ({
    getBreadcrumb: () => ({ label: formatForkLabel(params.fork) }),
    redirectOnNetworkChange: '/ethereum/forks',
  }),
  head: ctx => ({
    meta: [
      { title: `${ctx.params.fork} | Forks | ${import.meta.env.VITE_BASE_TITLE}` },
      {
        name: 'description',
        content: `Activation epoch and details of the ${ctx.params.fork} Ethereum network upgrade.`,
      },
      { property: 'og:url', content: `${import.meta.env.VITE_BASE_URL}/ethereum/forks/${ctx.params.fork}` },
      { property: 'og:type', content: 'website' },
      { property: 'og:title', content: `${ctx.params.fork} | Forks | ${import.meta.env.VITE_BASE_TITLE}` },
      {
        property: 'og:description',
        content: `Activation epoch and details of the ${ctx.params.fork} Ethereum network upgrade.`,
      },
      { property: 'og:image', content: `${import.meta.env.VITE_BASE_URL}/images/ethereum/forks.png` },
      { name: 'twitter:url', content: `${import.meta.env.VITE_BASE_URL}/ethereum/forks/${ctx.params.fork}` },
      { name: 'twitter:title', content: `${ctx.params.fork} | Forks | ${import.meta.env.VITE_BASE_TITLE}` },
      {
        name: 'twitter:description',
        content: `Activation epoch and details of the ${ctx.params.fork} Ethereum network upgrade.`,
      },
      { name: 'twitter:image', content: `${import.meta.env.VITE_BASE_URL}/images/ethereum/forks.png` },
    ],
  }),
});
