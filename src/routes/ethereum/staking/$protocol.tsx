import { createFileRoute } from '@tanstack/react-router';
import { ProtocolPage } from '@/pages/ethereum/staking';
import { stakingProtocol, stakingSearchSchema } from '@/pages/ethereum/staking/constants';

const protocolName = (id: string): string => stakingProtocol(id)?.name ?? id;

export const Route = createFileRoute('/ethereum/staking/$protocol')({
  component: ProtocolPage,
  validateSearch: stakingSearchSchema,
  beforeLoad: ({ params }) => ({
    getBreadcrumb: () => ({ label: protocolName(params.protocol), clickable: false }),
  }),
  head: ctx => ({
    meta: [
      { title: `${protocolName(ctx.params.protocol)} | ${import.meta.env.VITE_BASE_TITLE}` },
      {
        name: 'description',
        content: 'Exchange rate, APR, flows and withdrawal queue of one liquid staking protocol.',
      },
      { property: 'og:url', content: `${import.meta.env.VITE_BASE_URL}/ethereum/staking/${ctx.params.protocol}` },
      { property: 'og:type', content: 'website' },
      { property: 'og:title', content: `${protocolName(ctx.params.protocol)} | ${import.meta.env.VITE_BASE_TITLE}` },
      {
        property: 'og:description',
        content: 'Exchange rate, APR, flows and withdrawal queue of one liquid staking protocol.',
      },
      { name: 'twitter:url', content: `${import.meta.env.VITE_BASE_URL}/ethereum/staking/${ctx.params.protocol}` },
      { name: 'twitter:title', content: `${protocolName(ctx.params.protocol)} | ${import.meta.env.VITE_BASE_TITLE}` },
      {
        name: 'twitter:description',
        content: 'Exchange rate, APR, flows and withdrawal queue of one liquid staking protocol.',
      },
    ],
  }),
});
