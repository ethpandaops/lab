import { describe, expect, it, vi } from 'vitest';
import type { JSX, ReactNode } from 'react';

import { NetworkContext } from '@/contexts/NetworkContext';
import { getBoundsQueryKey } from '@/lab-api/@tanstack/react-query.gen';
import { render, screen, server, waitFor } from '@/test-utils';
import { finalityHandlers, gloasNetwork } from '@/test-utils/handlers';
import { createQueryClient } from '@/utils/query-client';

import { LatestFinality } from './LatestFinality';

function wrapper({ children }: { children: ReactNode }): JSX.Element {
  return (
    <NetworkContext
      value={{ currentNetwork: gloasNetwork, networks: [gloasNetwork], isLoading: false, setCurrentNetwork: vi.fn() }}
    >
      {children}
    </NetworkContext>
  );
}

describe('LatestFinality', () => {
  it('shows the newest finalized epoch and how many nodes are on its root', async () => {
    server.use(finalityHandlers.bounds, ...finalityHandlers.disputed);
    render(<LatestFinality />, { wrapper });
    expect(await screen.findByText('2 of 3')).toBeInTheDocument();
    expect(screen.getByText('496500')).toBeInTheDocument();
    expect(screen.getByText('2 roots reported')).toBeInTheDocument();
    expect(screen.getByText('12.8 min')).toBeInTheDocument();
  });

  it('says it could not refresh when the read fails', async () => {
    server.use(finalityHandlers.bounds, ...finalityHandlers.failure);
    render(<LatestFinality />, { wrapper, client: createQueryClient({ retry: false, retryDelay: 0 }) });
    expect(await screen.findByText('Could not refresh')).toBeInTheDocument();
  });

  it('renders nothing on a network without the table', async () => {
    server.use(finalityHandlers.noTables);
    const client = createQueryClient({ retry: false });
    const { container } = render(<LatestFinality />, { wrapper, client });
    await waitFor(() =>
      expect(client.getQueryState(getBoundsQueryKey({ path: { network: gloasNetwork.name } }))?.status).toBe('success')
    );
    expect(container).toBeEmptyDOMElement();
  });
});
