import { describe, expect, it, vi } from 'vitest';
import type { JSX, ReactNode } from 'react';
import { NetworkContext } from '@/contexts/NetworkContext';
import { render, screen, server, waitFor } from '@/test-utils';
import { gloasHandlers, gloasNetwork } from '@/test-utils/handlers';
import { slotToTimestamp } from '@/utils/beacon';
import { createQueryClient } from '@/utils/query-client';
import { SlotArrivals } from './SlotArrivals';

function wrapper({ children }: { children: ReactNode }): JSX.Element {
  return (
    <NetworkContext
      value={{ currentNetwork: gloasNetwork, networks: [gloasNetwork], isLoading: false, setCurrentNetwork: vi.fn() }}
    >
      {children}
    </NetworkContext>
  );
}

const slotTime = (slot: number): number => slotToTimestamp(slot, gloasNetwork.genesis_time);

describe('SlotArrivals', () => {
  it('marks the canonical root among competing roots and keeps signed differences', async () => {
    server.use(gloasHandlers.bounds, gloasHandlers.arrivals);
    render(<SlotArrivals timestamp={slotTime(100)} canonicalRoot="0x9876543210fedcba" />, { wrapper });
    const canonical = (await screen.findByText('0x98765432')).closest('tr');
    expect(canonical).toHaveTextContent('Canonical');
    expect(canonical).toHaveTextContent('+42 ms');
    const competing = screen.getByText('0xabcdef01').closest('tr');
    expect(competing).not.toHaveTextContent('Canonical');
    expect(competing).toHaveTextContent('-20 ms');
    expect(competing).toHaveTextContent('+15 ms');
  });

  it('waits for a slot the table has not reached instead of reading it', async () => {
    server.use(gloasHandlers.bounds, gloasHandlers.failure);
    render(<SlotArrivals timestamp={slotTime(1000)} />, { wrapper });
    expect(await screen.findByText('This slot is not processed yet')).toBeInTheDocument();
  });

  it('shows a skeleton while loading and says when loading fails', async () => {
    server.use(gloasHandlers.bounds, gloasHandlers.pending);
    const { container, unmount } = render(<SlotArrivals timestamp={slotTime(100)} />, { wrapper });
    await waitFor(() => expect(container.querySelector('.animate-shimmer')).not.toBeNull());
    unmount();
    server.use(gloasHandlers.failure);
    render(<SlotArrivals timestamp={slotTime(100)} />, {
      wrapper,
      client: createQueryClient({ retry: false, retryDelay: 0 }),
    });
    expect(await screen.findByText('Could not load arrival times')).toBeInTheDocument();
  });

  it('says when no validated block was observed', async () => {
    server.use(gloasHandlers.bounds, gloasHandlers.empty);
    render(<SlotArrivals timestamp={slotTime(101)} />, { wrapper });
    expect(await screen.findByText('No validated block was observed in this slot')).toBeInTheDocument();
  });
});
