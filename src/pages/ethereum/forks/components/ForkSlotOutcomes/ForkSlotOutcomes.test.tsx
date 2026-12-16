import { describe, expect, it, vi } from 'vitest';
import type { JSX, ReactNode } from 'react';
import { NetworkContext } from '@/contexts/NetworkContext';
import { render, screen, server, waitFor } from '@/test-utils';
import { gloasHandlers, gloasNetwork } from '@/test-utils/handlers';
import { createQueryClient } from '@/utils/query-client';
import { ForkSlotOutcomes } from './ForkSlotOutcomes';

function wrapper({ children }: { children: ReactNode }): JSX.Element {
  return (
    <NetworkContext
      value={{ currentNetwork: gloasNetwork, networks: [gloasNetwork], isLoading: false, setCurrentNetwork: vi.fn() }}
    >
      {children}
    </NetworkContext>
  );
}

describe('ForkSlotOutcomes', () => {
  it('compares matched complete epochs, stopping both sides at the first unresolved epoch', async () => {
    server.use(gloasHandlers.bounds, gloasHandlers.outcomes);
    render(<ForkSlotOutcomes epoch={2} />, { wrapper });
    expect(await screen.findByText(/1 complete epoch on each side/)).toBeInTheDocument();
    // Epoch 1 has the missed slot 32 and epoch 2 the empty slot 64; epoch 3 holds the unknown slot 96.
    expect(screen.getAllByText('1 of 32')).toHaveLength(2);
    expect(screen.getAllByText('n/a')).toHaveLength(3);
  });

  it('shows a skeleton while loading and says when loading fails', async () => {
    server.use(gloasHandlers.bounds, gloasHandlers.pending);
    const { container, unmount } = render(<ForkSlotOutcomes epoch={2} />, { wrapper });
    await waitFor(() => expect(container.querySelector('.animate-shimmer')).not.toBeNull());
    unmount();
    server.use(gloasHandlers.failure);
    render(<ForkSlotOutcomes epoch={2} />, { wrapper, client: createQueryClient({ retry: false, retryDelay: 0 }) });
    expect(await screen.findByText('Could not load slot outcomes')).toBeInTheDocument();
  });

  it('says which side has no complete epoch', async () => {
    server.use(gloasHandlers.bounds, gloasHandlers.empty);
    render(<ForkSlotOutcomes epoch={2} />, { wrapper });
    expect(await screen.findByText('No complete epoch after Gloas yet')).toBeInTheDocument();
  });

  it('says when the outcome table has not backfilled to the fork yet', async () => {
    server.use(gloasHandlers.boundsAfterFork, gloasHandlers.outcomes);
    render(<ForkSlotOutcomes epoch={2} />, { wrapper });
    expect(await screen.findByText('Slot outcomes do not reach back to Gloas yet')).toBeInTheDocument();
  });
});
