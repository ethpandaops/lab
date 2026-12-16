import { describe, expect, it, vi } from 'vitest';
import type { JSX, ReactNode } from 'react';
import { NetworkContext } from '@/contexts/NetworkContext';
import { getBoundsQueryKey } from '@/lab-api/@tanstack/react-query.gen';
import { render, screen, server, waitFor } from '@/test-utils';
import { gloasHandlers, gloasNetwork } from '@/test-utils/handlers';
import { createQueryClient } from '@/utils/query-client';
import { GossipTopics } from './GossipTopics';

function wrapper({ children }: { children: ReactNode }): JSX.Element {
  return (
    <NetworkContext
      value={{ currentNetwork: gloasNetwork, networks: [gloasNetwork], isLoading: false, setCurrentNetwork: vi.fn() }}
    >
      {children}
    </NetworkContext>
  );
}

describe('GossipTopics', () => {
  it("lists every page of the table's latest closed hour, keeping each key's newest recount", async () => {
    server.use(gloasHandlers.bounds, gloasHandlers.traffic);
    render(<GossipTopics />, { wrapper });
    expect(await screen.findByText('beacon_block')).toBeInTheDocument();
    expect(screen.getByText('execution_payload')).toBeInTheDocument();
    expect(screen.getByText('1.0 KiB')).toBeInTheDocument();
    expect(screen.queryByText('4.0 KiB')).not.toBeInTheDocument();
    expect(screen.getByText('ef01')).toBeInTheDocument();
    expect(screen.queryByText(/NaN/)).not.toBeInTheDocument();
  });

  it('renders nothing on a network without the table', async () => {
    server.use(gloasHandlers.noTables, gloasHandlers.failure);
    const client = createQueryClient({ retry: false });
    const { container } = render(<GossipTopics />, { wrapper, client });
    const bounds = getBoundsQueryKey({ path: { network: 'hoodi' } });
    await waitFor(() => expect(client.getQueryState(bounds)?.status).toBe('success'));
    expect(container).toBeEmptyDOMElement();
    expect(client.getQueryCache().findAll({ predicate: query => query.state.fetchStatus !== 'idle' })).toHaveLength(0);
  });

  it('shows a skeleton while the traces load', async () => {
    server.use(gloasHandlers.bounds, gloasHandlers.pending);
    const { container } = render(<GossipTopics />, { wrapper });
    await waitFor(() => expect(container.querySelector('.animate-shimmer')).not.toBeNull());
  });

  it('says when the hour has no traces', async () => {
    server.use(gloasHandlers.bounds, gloasHandlers.empty);
    render(<GossipTopics />, { wrapper });
    expect(await screen.findByText('No GossipSub traces in this hour')).toBeInTheDocument();
  });

  it('says when the traces fail to load', async () => {
    server.use(gloasHandlers.bounds, gloasHandlers.failure);
    render(<GossipTopics />, { wrapper, client: createQueryClient({ retry: false, retryDelay: 0 }) });
    expect(await screen.findByText('Could not load GossipSub traces')).toBeInTheDocument();
  });
});
