import { describe, expect, it, vi } from 'vitest';
import type { JSX, ReactNode } from 'react';

import { NetworkContext } from '@/contexts/NetworkContext';
import { render, screen, server } from '@/test-utils';
import { FORK_CHOICE_ORPHAN, FORK_CHOICE_SLOT_START, forkChoiceHandlers, gloasNetwork } from '@/test-utils/handlers';

import { ForkChoiceAtReorg } from './ForkChoiceAtReorg';

function wrapper({ children }: { children: ReactNode }): JSX.Element {
  return (
    <NetworkContext
      value={{ currentNetwork: gloasNetwork, networks: [gloasNetwork], isLoading: false, setCurrentNetwork: vi.fn() }}
    >
      {children}
    </NetworkContext>
  );
}

describe('ForkChoiceAtReorg', () => {
  it('shows both blocks at the median weight of boost-counting nodes, and every client', async () => {
    server.use(forkChoiceHandlers.bounds, forkChoiceHandlers.success);
    render(<ForkChoiceAtReorg slotStartDateTime={FORK_CHOICE_SLOT_START} blockRoot={FORK_CHOICE_ORPHAN} />, {
      wrapper,
    });
    expect(await screen.findByText('553,279 ETH')).toBeInTheDocument();
    expect(screen.getByText('43,488 ETH')).toBeInTheDocument();
    expect(screen.getByText('This block')).toBeInTheDocument();
    const lighthouse = screen.getByText('Lighthouse').closest('tr');
    expect(lighthouse).toHaveTextContent(/^Lighthouse11$/);
  });

  it('says the data is unavailable when the read fails', async () => {
    server.use(forkChoiceHandlers.bounds, forkChoiceHandlers.failure);
    render(<ForkChoiceAtReorg slotStartDateTime={FORK_CHOICE_SLOT_START} blockRoot={FORK_CHOICE_ORPHAN} />, {
      wrapper,
    });
    expect(await screen.findByText('Unavailable')).toBeInTheDocument();
  });
});
