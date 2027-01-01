import type { JSX, ReactNode } from 'react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { NetworkContext } from '@/contexts/NetworkContext';
import { fireEvent, render, screen, server, waitFor } from '@/test-utils';
import { boundsHandlers, requestFeesHandlers as handlers, requestFeesNetwork } from '@/test-utils/handlers';
import { freezeNow, NOW_MS } from '@/test-utils/time';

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

/** What the panel says about a contract now: its fee, then the rest */
const nowOf = async (label: string): Promise<(string | null)[]> =>
  [...(await screen.findByText(`${label} now`)).parentElement!.querySelectorAll('dd')].map(cell => cell.textContent);

describe('RequestFees', () => {
  let restore: () => void;
  beforeEach(() => {
    restore = freezeNow();
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(390);
    server.use(handlers.bounds);
  });
  afterEach(() => {
    restore();
    vi.restoreAllMocks();
  });

  it('shows the lowest fee and an empty queue on a quiet day, and how old they are', async () => {
    server.use(handlers.quiet);
    render(<RequestFees days={1} />, { wrapper });

    expect(await nowOf('Exits')).toEqual(['1 wei', 'Normal0 waiting']);
    expect(await nowOf('Consolidations')).toEqual(['1 wei', 'Normal0 waiting']);
    expect(screen.getByText('9s ago')).toBeInTheDocument();
    expect(await screen.findAllByText('Never expensive')).toHaveLength(2);
  });

  it('says a fee is out of reach, and when each contract is back to normal', async () => {
    server.use(handlers.spike);
    render(<RequestFees days={1} />, { wrapper });

    // 706 and 1,192 blocks of 12 seconds, less the 9 since the block
    expect(await nowOf('Exits')).toEqual(['More ETH than exists', 'Normal in ~2h 22m1,984 waiting']);
    expect(await nowOf('Consolidations')).toEqual(['More ETH than exists', 'Normal in ~3h 59m1,778 waiting']);
    expect(await screen.findAllByText(/Expensive since/)).toHaveLength(2);
  });

  it('adds up how long the fee was expensive in the last 24 hours', async () => {
    server.use(handlers.easing);
    render(<RequestFees days={1} />, { wrapper });

    // Exits fell from 2,000 by 2 a block: 707 blocks of 12 seconds over 587
    expect(await screen.findByText('2h 22m')).toBeInTheDocument();
    expect(screen.getByText(/^2h 40m in 24 hours$/)).toBeInTheDocument();
  });

  it('draws a peak below the fees no one can pay at its height', async () => {
    server.use(handlers.high);
    render(<RequestFees days={1} />, { wrapper });

    const graph = await screen.findByRole('slider', { name: 'Request fees over time' });
    const normal = Number(graph.querySelector('line[stroke-dasharray="2 3"]')?.getAttribute('y1'));
    const points = [...graph.querySelectorAll('path[fill="none"]')].flatMap(path =>
      [...(path.getAttribute('d') ?? '').matchAll(/[\d.]+ ([\d.]+)/g)].map(point => Number(point[1]))
    );
    const [highest, lowest] = [Math.min(...points), Math.max(...points)];
    // 950 over 587, the excess the dashed line stands for
    expect((lowest - highest) / (lowest - normal)).toBeCloseTo(950 / 587, 1);
  });

  it('reads the fee at a time with the arrow keys', async () => {
    server.use(handlers.easing);
    render(<RequestFees days={1} />, { wrapper });

    const graph = await screen.findByRole('slider', { name: 'Request fees over time' });
    expect(graph).toHaveAttribute(
      'aria-valuetext',
      expect.stringMatching(/Exits 16.5 gwei, Consolidations 0.0104 ETH$/)
    );
    fireEvent.keyDown(graph, { key: 'Home' });
    expect(graph).toHaveAttribute('aria-valuetext', expect.stringMatching(/Exits 1 wei, Consolidations 1 wei$/));
  });

  it('counts the days a longer range was expensive, and names its start when the data has less', async () => {
    server.use(handlers.quiet, handlers.hourly);
    render(<RequestFees days={30} />, { wrapper });

    expect(await screen.findByText('Highest per 4 hours')).toBeInTheDocument();
    expect(screen.getByText('1 day')).toBeInTheDocument();
  });

  it('never calls a range quiet that the data does not cover', async () => {
    server.use(
      handlers.quiet,
      http.get('*/fct_execution_request_queue_daily', () =>
        HttpResponse.json({
          fct_execution_request_queue_daily: [
            { contract: 'withdrawal', day_start_date: '2026-09-20', updated_date_time: NOW_MS / 1000 },
            { contract: 'consolidation', day_start_date: '2026-09-20', updated_date_time: NOW_MS / 1000 },
          ],
        })
      )
    );
    render(<RequestFees days={365} />, { wrapper });

    expect(await screen.findAllByText('since Sep 20, 2026')).toHaveLength(2);
    expect(screen.queryByText('in a year')).not.toBeInTheDocument();
  });

  it('says how far the history goes when it stopped, and leaves the time since out of the count', async () => {
    const twoDaysAgo = NOW_MS / 1000 - 2 * 86_400;
    server.use(
      handlers.spike,
      http.get('*/fct_execution_request_queue_daily', () =>
        HttpResponse.json({
          fct_execution_request_queue_daily: ['withdrawal', 'consolidation'].flatMap(contract =>
            Array.from({ length: 120 }, (_, i) => ({
              contract,
              day_start_date: new Date((twoDaysAgo - i * 86_400) * 1000).toISOString().slice(0, 10),
              max_excess: i === 5 ? 700 : 0,
              expensive_seconds: i === 5 ? 3600 : 0,
              updated_date_time: twoDaysAgo,
            }))
          ),
        })
      )
    );
    render(<RequestFees days={90} />, { wrapper });

    expect(await screen.findAllByText(/^1h in all, up to Sep 24, \d\d:\d\d$/)).toHaveLength(2);
    expect(screen.getAllByText('1 day')).toHaveLength(2);
    const graph = screen.getByRole('slider', { name: 'Request fees over time' });
    fireEvent.keyDown(graph, { key: 'ArrowLeft' });
    expect(graph).toHaveAttribute('aria-valuetext', 'Sep 25: no data yet');
  });

  it('does not say an old spike is still going on', async () => {
    server.use(handlers.stale);
    render(<RequestFees days={1} />, { wrapper });

    expect(await screen.findByText('25m old')).toBeInTheDocument();
    expect(await screen.findAllByText('Never expensive')).not.toHaveLength(0);
    expect(screen.queryByText(/Expensive since/)).not.toBeInTheDocument();
  });

  it('shows no numbers once they are out of date', async () => {
    server.use(handlers.stale);
    render(<RequestFees days={1} />, { wrapper });

    expect(await screen.findByText('25m old')).toBeInTheDocument();
    expect(await nowOf('Exits')).toEqual(['—']);
    expect(await nowOf('Consolidations')).toEqual(['—']);
  });

  it('says when the fees could not be loaded', async () => {
    server.use(handlers.failure);
    render(<RequestFees days={1} />, { wrapper });

    expect(await screen.findByText(/Could not load the fees/)).toBeInTheDocument();
  });

  it('says so when a network counts requests but has no recent fees', async () => {
    server.use(handlers.empty);
    render(<RequestFees days={1} />, { wrapper });

    expect(await screen.findByText(/Could not load the fees/)).toBeInTheDocument();
  });

  it('asks for nothing and shows nothing on a network that does not collect requests', async () => {
    server.use(boundsHandlers.success);
    const { client } = render(<RequestFees days={1} />, { wrapper });

    await waitFor(() =>
      expect(
        client
          .getQueryCache()
          .getAll()
          .filter(query => query.state.status === 'success')
      ).toHaveLength(1)
    );
    expect(client.isFetching()).toBe(0);
    expect(screen.queryByText('Request fees')).not.toBeInTheDocument();
  });

  it('explains the numbers behind the question mark', async () => {
    server.use(handlers.quiet);
    render(<RequestFees days={1} />, { wrapper });

    fireEvent.click(await screen.findByRole('button', { name: 'How the request fee is worked out' }));
    expect(screen.getByText(/Normal is below 0.001 ETH/)).toBeInTheDocument();
  });
});
