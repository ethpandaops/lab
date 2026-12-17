import { createFileRoute, redirect } from '@tanstack/react-router';
import { DetailPage } from '@/pages/ethereum/entities';
import { entityDetailSearchSchema } from '@/pages/ethereum/entities/constants';
import { entityPageName } from '@/pages/ethereum/entities/utils/labels';

export const Route = createFileRoute('/ethereum/entities/$entity')({
  component: DetailPage,
  validateSearch: entityDetailSearchSchema,
  beforeLoad: ({ params }) => {
    // Links to the retired "*lido" group open the entity it was named after
    if (params.entity.startsWith('*')) {
      throw redirect({ to: '/ethereum/entities/$entity', params: { entity: params.entity.slice(1) }, replace: true });
    }
    return {
      getBreadcrumb: () => ({ label: entityPageName(params.entity) }),
      redirectOnNetworkChange: '/ethereum/entities',
    };
  },
  head: ctx => ({
    meta: [
      { title: `${entityPageName(ctx.params.entity)} | ${import.meta.env.VITE_BASE_TITLE}` },
      {
        name: 'description',
        content:
          'Stake, attestation and block proposal performance of one staking entity against the network, its blocks and the clients it runs.',
      },
      { property: 'og:url', content: `${import.meta.env.VITE_BASE_URL}/ethereum/entities/${ctx.params.entity}` },
      { property: 'og:type', content: 'website' },
      { property: 'og:title', content: `${entityPageName(ctx.params.entity)} | ${import.meta.env.VITE_BASE_TITLE}` },
      {
        property: 'og:description',
        content:
          'Stake, attestation and block proposal performance of one staking entity against the network, its blocks and the clients it runs.',
      },
      { name: 'twitter:url', content: `${import.meta.env.VITE_BASE_URL}/ethereum/entities/${ctx.params.entity}` },
      { name: 'twitter:title', content: `${entityPageName(ctx.params.entity)} | ${import.meta.env.VITE_BASE_TITLE}` },
      {
        name: 'twitter:description',
        content:
          'Stake, attestation and block proposal performance of one staking entity against the network, its blocks and the clients it runs.',
      },
    ],
  }),
});
