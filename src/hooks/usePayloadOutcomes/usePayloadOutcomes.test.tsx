import { describe, it, expect, vi } from 'vitest';
import type { JSX, ReactNode } from 'react';
import { NetworkContext } from '@/contexts/NetworkContext';
import { EpochOutcomes } from '@/pages/ethereum/epochs/components/EpochOutcomes/EpochOutcomes';
import { ForkSlotOutcomes } from '@/pages/ethereum/forks/components/ForkSlotOutcomes/ForkSlotOutcomes';
import { SlotArrivals } from '@/pages/ethereum/slots/components/SlotArrivals/SlotArrivals';
import { GossipTopics } from '@/pages/xatu/nodes/components/GossipTopics/GossipTopics';
import { fireEvent, render, screen, server } from '@/test-utils';
import { gloasHandlers, gloasNetwork } from '@/test-utils/handlers';
import { createQueryClient } from '@/utils/query-client';
import { NOW_MS } from '@/test-utils/time';

function wrapper({ children }: { children: ReactNode }): JSX.Element {
  return (
    <NetworkContext
      value={{ currentNetwork: gloasNetwork, networks: [gloasNetwork], isLoading: false, setCurrentNetwork: vi.fn() }}
    >
      {children}
    </NetworkContext>
  );
}

describe('Gloas network observations', () => {
  it('compares matched epochs, excluding the unresolved second epoch on both sides', async () => {
    server.use(gloasHandlers.outcomes);
    render(<ForkSlotOutcomes epoch={2} />, { wrapper });
    expect(await screen.findByText(/1 complete epoch on each side/)).toBeInTheDocument();
    expect(screen.getAllByText('1 of 32')).toHaveLength(2);
    expect(screen.getAllByText('N/A')).toHaveLength(3);
  });
  it('keeps the empty first slot in the epoch and links all 32 slots', async () => {
    server.use(gloasHandlers.outcomes);
    render(<EpochOutcomes startSlot={64} />, { wrapper });
    const first = await screen.findByRole('link', { name: 'Slot 64, Empty' });
    expect(first).toHaveAttribute('href', '/ethereum/slots/64');
    expect(screen.getByText('Full').parentElement).toHaveTextContent('31');
    expect(screen.getByText('Empty').parentElement).toHaveTextContent('1');
    expect(screen.getAllByRole('link')).toHaveLength(32);
  });
  it('shows the hovered slot and keeps zero votes distinct from zero present votes', async () => {
    server.use(gloasHandlers.outcomes);
    render(<EpochOutcomes startSlot={64} />, { wrapper });
    const first = await screen.findByRole('link', { name: 'Slot 64, Empty' });
    fireEvent.mouseEnter(first);
    const tip = screen.getByRole('tooltip');
    expect(tip).toHaveTextContent('Self-built');
    expect(tip).toHaveTextContent('#1234');
    expect(tip).toHaveTextContent('0 of 427');
    fireEvent.mouseLeave(first);
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
    const second = screen.getByRole('link', { name: 'Slot 65, Full' });
    fireEvent.focus(second);
    expect(screen.getByRole('tooltip')).toHaveTextContent('#5');
    expect(screen.getByRole('tooltip')).toHaveTextContent('No votes');
    fireEvent.keyDown(second, { key: 'Escape' });
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
  });
  it('shows competing roots and keeps signed deltas separate for the same observer', async () => {
    server.use(gloasHandlers.arrival);
    render(<SlotArrivals timestamp={1234} />, { wrapper });
    expect(await screen.findByText('-20 ms')).toBeInTheDocument();
    expect(screen.getByText('+15 ms')).toBeInTheDocument();
    expect(screen.getByText('0xabc')).toBeInTheDocument();
    expect(screen.getByText('0xdef')).toBeInTheDocument();
    expect(screen.getByText('+42 ms')).toBeInTheDocument();
    expect(screen.getAllByText('GossipSub')).toHaveLength(2);
  });
  it('keeps the latest closed-hour recount per sentry, topic and fork digest', async () => {
    server.use(gloasHandlers.traffic);
    render(<GossipTopics now={NOW_MS / 1000} />, { wrapper });
    expect(await screen.findAllByText('execution_payload')).toHaveLength(2);
    expect(screen.queryByText('4.0 KiB')).not.toBeInTheDocument();
    expect(screen.getByText('ef01')).toBeInTheDocument();
    expect(screen.getByText('1.0 KiB')).toBeInTheDocument();
  });
  it.each([
    ['fork', <ForkSlotOutcomes key="fork" epoch={2} />, /complete epoch on each side/],
    ['epoch', <EpochOutcomes key="epoch" startSlot={64} />, /No finalized outcomes/],
    ['slot', <SlotArrivals key="slot" timestamp={1234} />, /No arrivals/],
    ['topics', <GossipTopics key="topics" now={NOW_MS / 1000} />, /No GossipSub traces/],
  ] as const)('%s distinguishes missing data from a failed request', async (_, view, empty) => {
    server.use(gloasHandlers.empty);
    const { unmount } = render(view, { wrapper });
    expect(await screen.findByText(empty)).toBeInTheDocument();
    unmount();
    server.use(gloasHandlers.failure);
    // Exercise the app's unlimited retry default without waiting for the backoff.
    render(view, { wrapper, client: createQueryClient({ retryDelay: 0 }) });
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });
  it('shows skeletons while the tables load', () => {
    server.use(gloasHandlers.pending);
    const { container } = render(
      <>
        <GossipTopics now={NOW_MS / 1000} />
        <SlotArrivals timestamp={1234} />
        <EpochOutcomes startSlot={64} />
        <ForkSlotOutcomes epoch={2} />
      </>,
      { wrapper }
    );
    expect(container.querySelectorAll('.animate-shimmer')).toHaveLength(4);
  });
});
