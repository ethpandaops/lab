import { keepPreviousData, type QueryClient, useQuery } from '@tanstack/react-query';
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { delay, http, HttpResponse } from 'msw';
import { type JSX, useState } from 'react';
import { describe, expect, it } from 'vitest';

import { fctBlockServiceListOptions } from '@/api/@tanstack/react-query.gen';
import { fctBlockServiceList } from '@/api/sdk.gen';
import { useNetwork } from '@/hooks/useNetwork';
import { fireEvent, render, screen, waitFor } from '@/test-utils';
import { boundsHandlers, configHandlers } from '@/test-utils/handlers';
import { server } from '@/test-utils/server';

import { NetworkProvider } from './NetworkProvider';

const HOODI_PROPOSER = 1;
const SEPOLIA_PROPOSER = 2;

const query = { page_size: 1 };
const firstProposer = (data?: { fct_block?: { proposer_index?: number }[] }): string =>
  String(data?.fct_block?.[0]?.proposer_index ?? 'loading');

/** A generated query, whose key can't name the network, in a component that doesn't read the network */
function Generated(): JSX.Element {
  const { data } = useQuery({ ...fctBlockServiceListOptions({ query }), staleTime: Infinity });
  return <output aria-label="generated">{firstProposer(data)}</output>;
}

/** A hand-written key without the network, read in two steps, that holds the previous data while the next loads */
function HandWritten(): JSX.Element {
  const [page, setPage] = useState(0);
  const { data } = useQuery({
    queryKey: ['first-block', page],
    queryFn: async () => {
      await fctBlockServiceList({ query, throwOnError: true });
      return (await fctBlockServiceList({ query, throwOnError: true })).data;
    },
    placeholderData: keepPreviousData,
  });
  return (
    <>
      <output aria-label="hand-written">{firstProposer(data)}</output>
      <button onClick={() => setPage(1)}>Next page</button>
    </>
  );
}

function Switcher(): JSX.Element {
  const { networks, setCurrentNetwork } = useNetwork();
  return (
    <>
      {networks.map(network => (
        <button key={network.name} onClick={() => setCurrentNetwork(network)}>
          {network.name}
        </button>
      ))}
    </>
  );
}

const shown = (): (string | null)[] =>
  ['generated', 'hand-written'].map(name => screen.getByRole('status', { name }).textContent);
const switchTo = (name: string): void => void fireEvent.click(screen.getByRole('button', { name }));

/** Each network answers with its own proposer; `held` answers only once released */
function serveBlocks(held?: string): () => void {
  let release = (): void => undefined;
  const released = new Promise<void>(resolve => (release = resolve));
  server.use(
    configHandlers.success,
    boundsHandlers.success,
    http.get('*/api/v1/:network/fct_block', async ({ params }) => {
      if (params.network === held) await released;
      const proposer = params.network === 'hoodi' ? HOODI_PROPOSER : SEPOLIA_PROPOSER;
      return HttpResponse.json({ fct_block: [{ proposer_index: proposer }] });
    })
  );
  return release;
}

/** The reads on their own page, on Hoodi */
async function renderOnHoodi(): Promise<QueryClient> {
  const page = createRootRoute({
    component: () => (
      <NetworkProvider>
        <Generated />
        <HandWritten />
        <Switcher />
      </NetworkProvider>
    ),
  });
  const history = createMemoryHistory({ initialEntries: ['/?network=hoodi'] });
  const { client } = render(<RouterProvider router={createRouter({ routeTree: page, history }) as never} />);
  await screen.findByRole('button', { name: 'hoodi' });
  return client;
}

describe('NetworkProvider', () => {
  it('never shows the previous network’s data after a switch, whatever the query key says', async () => {
    const release = serveBlocks('sepolia');
    await renderOnHoodi();
    await waitFor(() => expect(shown()).toEqual(['1', '1']));

    switchTo('sepolia');
    expect(shown()).toEqual(['loading', 'loading']);
    release();
    await waitFor(() => expect(shown()).toEqual(['2', '2']));
  });

  it('still holds the previous data on the same network', async () => {
    serveBlocks();
    const client = await renderOnHoodi();
    await waitFor(() => expect(shown()).toEqual(['1', '1']));

    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(shown()).toEqual(['1', '1']);
    await waitFor(() => expect(client.isFetching()).toBe(0));
  });

  it('keeps a read that a switch interrupts out of the previous network’s data', async () => {
    const release = serveBlocks('hoodi');
    await renderOnHoodi();
    await delay(20);
    switchTo('sepolia');
    await waitFor(() => expect(shown()).toEqual(['2', '2']));

    release();
    await delay(50);
    switchTo('hoodi');
    expect(shown()).toEqual(['loading', 'loading']);
    await waitFor(() => expect(shown()).toEqual(['1', '1']));
  });
});
