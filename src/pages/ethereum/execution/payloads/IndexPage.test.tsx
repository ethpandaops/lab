import { delay, http, HttpResponse } from 'msw';
import { QueryClientProvider } from '@tanstack/react-query';
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from '@tanstack/react-router';
import { describe, expect, it, vi } from 'vitest';
import { REFERENCE_NODE_CLASS } from '@/constants';
import { NetworkContext } from '@/contexts/NetworkContext';
import type { Network } from '@/hooks/useConfig/useConfig.types';
import { render, screen, server } from '@/test-utils';
import { createQueryClient } from '@/utils/query-client';
import { IndexPage } from './IndexPage';
import { payloadsSearchSchema } from './IndexPage.types';

const network: Network = {
  name: 'mainnet',
  display_name: 'Mainnet',
  chain_id: 1,
  genesis_time: 1606824023,
  genesis_delay: 0,
  forks: { consensus: {} },
};

/** Serves one payload per node class, filtered as the API does, and the given answer to the reference node check */
function serve(nodeClasses: string[], check: () => Promise<HttpResponse<never>> | HttpResponse<object>): void {
  server.use(
    http.get('*/fct_engine_new_payload_by_el_client_hourly', check),
    http.get('*/int_engine_new_payload', ({ request }) => {
      const nodeClass = new URL(request.url).searchParams.get('node_class_eq');
      return HttpResponse.json({
        int_engine_new_payload: nodeClasses
          .filter(value => nodeClass === null || value === nodeClass)
          .map(value => ({
            block_number: value ? 111 : 222,
            node_class: value,
            slot: 1,
            slot_start_date_time: network.genesis_time,
          })),
      });
    }),
    http.get('*/api/v1/*', () => HttpResponse.json({}))
  );
}

function renderPage(): void {
  const root = createRootRoute({ component: Outlet });
  const page = createRoute({
    getParentRoute: () => root,
    path: '/ethereum/execution/payloads/',
    validateSearch: payloadsSearchSchema,
    component: IndexPage,
  });
  const router = createRouter({
    routeTree: root.addChildren([page]),
    history: createMemoryHistory({ initialEntries: ['/ethereum/execution/payloads/'] }),
  });
  render(
    <QueryClientProvider client={createQueryClient({ retry: false })}>
      <NetworkContext
        value={{ currentNetwork: network, setCurrentNetwork: vi.fn(), networks: [network], isLoading: false }}
      >
        <RouterProvider router={router as never} />
      </NetworkContext>
    </QueryClientProvider>
  );
}

describe('Payloads', () => {
  it('shows reference nodes without waiting to hear whether the network has any', async () => {
    serve(['', REFERENCE_NODE_CLASS], () => delay('infinite') as Promise<never>);
    renderPage();
    expect(await screen.findByText('111')).toBeInTheDocument();
    expect(screen.queryByText('222')).not.toBeInTheDocument();
  });

  it('shows every node where the network has no reference nodes', async () => {
    serve([''], () => HttpResponse.json({}));
    renderPage();
    expect(await screen.findByText('222')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'No reference nodes' })).toBeDisabled();
  });
});
