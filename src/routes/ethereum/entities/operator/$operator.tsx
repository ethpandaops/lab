import { createFileRoute } from '@tanstack/react-router';
import { OperatorPage } from '@/pages/ethereum/entities';
import { entityDetailSearchSchema } from '@/pages/ethereum/entities/constants';
import { entityPageName } from '@/pages/ethereum/entities/utils/labels';

const pageName = (operator: string): string => `${entityPageName(operator, 'operator')} (operator)`;

const description =
  'Stake, attestation and block proposal performance of the validators one operator runs, against the network, the entities it runs for and the clients it uses.';

export const Route = createFileRoute('/ethereum/entities/operator/$operator')({
  component: OperatorPage,
  validateSearch: entityDetailSearchSchema,
  beforeLoad: ({ params }) => ({
    getBreadcrumb: () => ({ label: pageName(params.operator) }),
    redirectOnNetworkChange: '/ethereum/entities',
  }),
  head: ctx => ({
    meta: [
      { title: `${pageName(ctx.params.operator)} | ${import.meta.env.VITE_BASE_TITLE}` },
      { name: 'description', content: description },
      {
        property: 'og:url',
        content: `${import.meta.env.VITE_BASE_URL}/ethereum/entities/operator/${ctx.params.operator}`,
      },
      { property: 'og:type', content: 'website' },
      {
        property: 'og:title',
        content: `${pageName(ctx.params.operator)} | ${import.meta.env.VITE_BASE_TITLE}`,
      },
      { property: 'og:description', content: description },
      {
        name: 'twitter:url',
        content: `${import.meta.env.VITE_BASE_URL}/ethereum/entities/operator/${ctx.params.operator}`,
      },
      {
        name: 'twitter:title',
        content: `${pageName(ctx.params.operator)} | ${import.meta.env.VITE_BASE_TITLE}`,
      },
      { name: 'twitter:description', content: description },
    ],
  }),
});
