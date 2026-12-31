import type { JSX, ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { NetworkContext } from '@/contexts/NetworkContext';
import { fireEvent, render, screen, server, waitFor } from '@/test-utils';
import { boundsHandlers, requestFeesHandlers as handlers, requestFeesNetwork } from '@/test-utils/handlers';
import { freezeNow } from '@/test-utils/time';

import { RequestFees } from './RequestFees';

function wrapper({ children }: { children: ReactNode }): JSX.Element {
  return (
    <NetworkContext
      value={{
        currentNetwork: requestFeesNetwork,
        networks: [requestFeesNetwork],
        isLoading: false,
        setCurrentNetwork: vi.fn(),
      }}
    >
      {children}
    </NetworkContext>
  );
}

/** What a contract's row says, cell by cell */
const row = async (label: string): Promise<(string | null)[]> =>
  [...(await screen.findByText(label)).closest('li')!.children].map(cell => cell.textContent);

describe('RequestFees', () => {
  let restore: () => void;
  beforeEach(() => {
    restore = freezeNow();
    server.use(handlers.bounds);
  });
  afterEach(() => restore());

  it('shows the lowest fee and an empty queue on a quiet day, and how old they are', async () => {
    server.use(handlers.quiet);
    render(<RequestFees />, { wrapper });

    expect(await row('Exits')).toEqual(['Exits', '1 wei', '0 waiting', 'Normal']);
    expect(await row('Consolidations')).toEqual(['Consolidations', '1 wei', '0 waiting', 'Normal']);
    expect(screen.getByText('9s ago')).toBeInTheDocument();
  });

  it('says a fee is out of reach, and when each contract is back to normal', async () => {
    server.use(handlers.spike);
    render(<RequestFees />, { wrapper });

    // 706 and 1,192 blocks of 12 seconds, less the 9 since the block
    expect(await row('Exits')).toEqual(['Exits', 'More ETH than exists', '1,984 waiting', 'Normal in ~2h 22m']);
    expect(await row('Consolidations')).toEqual([
      'Consolidations',
      'More ETH than exists',
      '1,778 waiting',
      'Normal in ~3h 59m',
    ]);
  });

  it('shows no numbers once they are out of date', async () => {
    server.use(handlers.stale);
    render(<RequestFees />, { wrapper });

    expect(await screen.findByText('25m old')).toBeInTheDocument();
    expect(await row('Exits')).toEqual(['Exits', '—', '—', '—']);
    expect(await row('Consolidations')).toEqual(['Consolidations', '—', '—', '—']);
  });

  it('says when the fees could not be loaded', async () => {
    server.use(handlers.failure);
    render(<RequestFees />, { wrapper });

    expect(await screen.findByText(/Could not load the fees/)).toBeInTheDocument();
  });

  it('shows nothing on a network that has no rows', async () => {
    server.use(handlers.empty);
    render(<RequestFees />, { wrapper });

    const title = await screen.findByText('Request fees now');
    await waitFor(() => expect(title).not.toBeInTheDocument());
  });

  it('asks for nothing and shows nothing on a network that does not collect requests', async () => {
    server.use(boundsHandlers.success);
    const { client } = render(<RequestFees />, { wrapper });

    await waitFor(() =>
      expect(
        client
          .getQueryCache()
          .getAll()
          .map(query => query.state.status)
      ).toEqual(['success', 'pending'])
    );
    expect(client.isFetching()).toBe(0);
    expect(screen.queryByText('Request fees now')).not.toBeInTheDocument();
  });

  it('explains the numbers behind the question mark', async () => {
    server.use(handlers.quiet);
    render(<RequestFees />, { wrapper });

    fireEvent.click(await screen.findByRole('button', { name: 'How the request fee is worked out' }));
    expect(screen.getByText(/Normal is below 0.001 ETH/)).toBeInTheDocument();
  });
});
