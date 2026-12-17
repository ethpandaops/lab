import { describe, expect, it, vi } from 'vitest';
import { http, HttpResponse } from 'msw';
import type { JSX, ReactNode } from 'react';

import { NetworkContext } from '@/contexts/NetworkContext';
import { NotificationProvider } from '@/providers/NotificationProvider';
import { getBoundsQueryKey } from '@/lab-api/@tanstack/react-query.gen';
import { fireEvent, render, screen, server, waitFor } from '@/test-utils';
import { FINALITY_EPOCH_START, finalityHandlers, gloasNetwork } from '@/test-utils/handlers';
import { createQueryClient } from '@/utils/query-client';

import { EpochFinality } from './EpochFinality';

function wrapper({ children }: { children: ReactNode }): JSX.Element {
  return (
    <NetworkContext
      value={{ currentNetwork: gloasNetwork, networks: [gloasNetwork], isLoading: false, setCurrentNetwork: vi.fn() }}
    >
      <NotificationProvider>{children}</NotificationProvider>
    </NetworkContext>
  );
}

describe('EpochFinality', () => {
  it('says how many nodes agree, with no node table when they all report one root', async () => {
    server.use(finalityHandlers.bounds, ...finalityHandlers.agreed);
    render(<EpochFinality epochStartDateTime={FINALITY_EPOCH_START} />, { wrapper });
    expect(await screen.findByText('3 agree on one root')).toBeInTheDocument();
    expect(screen.getByText('Finalized')).toBeInTheDocument();
    expect(screen.queryByText('Differs')).not.toBeInTheDocument();
  });

  it('lists the nodes, the one off the most common root first, when roots differ', async () => {
    server.use(finalityHandlers.bounds, ...finalityHandlers.disputed);
    render(<EpochFinality epochStartDateTime={FINALITY_EPOCH_START} />, { wrapper });
    expect(await screen.findByText('2 of 3 on the root below')).toBeInTheDocument();
    expect(screen.getByText('Roots differ')).toBeInTheDocument();
    // Only the differing node by default; the agreeing ones on request
    expect(screen.getAllByRole('row')).toHaveLength(2);
    expect(screen.getAllByRole('row')[1]).toHaveTextContent('n-3');
    fireEvent.click(screen.getByRole('button', { name: 'All 3' }));
    const rows = screen.getAllByRole('row');
    expect(rows).toHaveLength(4);
    expect(rows[1]).toHaveTextContent('n-3');
    expect(rows[1]).toHaveTextContent('Differs');
  });

  it("shows the nodes when one node's root changed, though first roots agree", async () => {
    server.use(finalityHandlers.bounds, ...finalityHandlers.changed);
    render(<EpochFinality epochStartDateTime={FINALITY_EPOCH_START} />, { wrapper });
    expect(await screen.findByText('Changed, 2 roots')).toBeInTheDocument();
    expect(screen.getByText('Roots differ')).toBeInTheDocument();
    expect(screen.getByText('3 first reported one root')).toBeInTheDocument();
    expect(screen.getByText('1 node')).toBeInTheDocument();
    expect(screen.queryByText(/agree on one root/)).not.toBeInTheDocument();
  });

  it.each([
    { split: [2, 1, 1], tied: false },
    { split: [2, 2, 1], tied: true },
  ])('marks a tie only when two roots have the most nodes: $split', async ({ split, tied }) => {
    const roots = split.flatMap((count, i) => Array.from({ length: count }, () => `0x${String(i).repeat(64)}`));
    server.use(
      finalityHandlers.bounds,
      http.get('*/fct_finalized_checkpoint_agreement', () =>
        HttpResponse.json({
          fct_finalized_checkpoint_agreement: [
            {
              epoch_start_date_time: FINALITY_EPOCH_START,
              block_root: roots[0],
              node_count: roots.length,
              block_root_node_count: split[0],
              block_root_count: split.length,
              node_count_by_implementation: { teku: roots.length },
            },
          ],
        })
      ),
      http.get('*/int_finalized_checkpoint_by_node', () =>
        HttpResponse.json({
          int_finalized_checkpoint_by_node: roots.map((root, i) => ({
            meta_client_name: `n-${i}`,
            meta_consensus_implementation: 'teku',
            block_root: root,
            reported_block_root_count: 1,
          })),
        })
      )
    );
    render(<EpochFinality epochStartDateTime={FINALITY_EPOCH_START} />, { wrapper });
    const summary = await screen.findByText(new RegExp(`^2 of ${roots.length} on the root below`));
    expect(summary.textContent?.endsWith(', tied')).toBe(tied);
  });

  it('says the data is unavailable when the read fails', async () => {
    server.use(finalityHandlers.bounds, ...finalityHandlers.failure);
    render(<EpochFinality epochStartDateTime={FINALITY_EPOCH_START} />, {
      wrapper,
      client: createQueryClient({ retry: false, retryDelay: 0 }),
    });
    expect(await screen.findByText('Unavailable')).toBeInTheDocument();
  });

  it('renders nothing for an epoch past the processed range, without reading it', async () => {
    server.use(finalityHandlers.bounds, ...finalityHandlers.agreed);
    const client = createQueryClient({ retry: false });
    const { container } = render(<EpochFinality epochStartDateTime={FINALITY_EPOCH_START + 7200} />, {
      wrapper,
      client,
    });
    const bounds = getBoundsQueryKey({ path: { network: gloasNetwork.name } });
    await waitFor(() => expect(client.getQueryState(bounds)?.status).toBe('success'));
    expect(container).toBeEmptyDOMElement();
    expect(client.getQueryCache().findAll({ predicate: query => query.state.fetchStatus !== 'idle' })).toHaveLength(0);
  });
});
