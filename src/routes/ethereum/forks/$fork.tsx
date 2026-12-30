import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';
import { DetailPage } from '@/pages/ethereum/forks';

const forkSearchSchema = z.object({
  /** What a required release's page counts: blocks, unless it says nodes */
  view: z.enum(['nodes']).optional().catch(undefined),
  /** Which stake its shares are of: all of it, unless it says known */
  stake: z.enum(['known']).optional().catch(undefined),
});

/** Whether a slug names a required release outside the fork schedule, whose page isn't about a network upgrade */
function isEipSlug(slug: string): boolean {
  return /^eip-\d+$/i.test(slug);
}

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
  if (isEipSlug(slug)) {
    return slug.toUpperCase();
  }
  // Regular fork: capitalize first letter
  return slug.charAt(0).toUpperCase() + slug.slice(1);
}

function pageTitle(slug: string): string {
  return `${isEipSlug(slug) ? formatForkLabel(slug) : slug} | Forks | ${import.meta.env.VITE_BASE_TITLE}`;
}

function pageDescription(slug: string): string {
  return isEipSlug(slug)
    ? `How much stake has updated for ${formatForkLabel(slug)}, what it changes, and the client version each node needs.`
    : `Detailed information about the ${slug} Ethereum network upgrade including activation epoch, timeline, and related blob schedule changes.`;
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
      { title: pageTitle(ctx.params.fork) },
      {
        name: 'description',
        content: pageDescription(ctx.params.fork),
      },
      { property: 'og:url', content: `${import.meta.env.VITE_BASE_URL}/ethereum/forks/${ctx.params.fork}` },
      { property: 'og:type', content: 'website' },
      { property: 'og:title', content: pageTitle(ctx.params.fork) },
      {
        property: 'og:description',
        content: pageDescription(ctx.params.fork),
      },
      { property: 'og:image', content: `${import.meta.env.VITE_BASE_URL}/images/ethereum/forks.png` },
      { name: 'twitter:url', content: `${import.meta.env.VITE_BASE_URL}/ethereum/forks/${ctx.params.fork}` },
      { name: 'twitter:title', content: pageTitle(ctx.params.fork) },
      {
        name: 'twitter:description',
        content: pageDescription(ctx.params.fork),
      },
      { name: 'twitter:image', content: `${import.meta.env.VITE_BASE_URL}/images/ethereum/forks.png` },
    ],
  }),
});
