import { describe, expect, it, vi } from 'vitest';
import { delay, http, HttpResponse } from 'msw';
import type { JSX, ReactNode } from 'react';

import { NetworkContext } from '@/contexts/NetworkContext';
import type { Network } from '@/hooks/useConfig/useConfig.types';
import { act, renderHook, server, waitFor } from '@/test-utils';
import { createQueryClient } from '@/utils/query-client';

import { useReferenceNodes } from './useReferenceNodes';

const network: Network = {
  name: 'hoodi',
  display_name: 'Hoodi',
  chain_id: 560048,
  genesis_time: 1742213400,
  genesis_delay: 0,
  forks: { consensus: {} },
};

function wrapper({ children }: { children: ReactNode }): JSX.Element {
  return (
    <NetworkContext
      value={{ currentNetwork: network, setCurrentNetwork: vi.fn(), networks: [network], isLoading: false }}
    >
      {children}
    </NetworkContext>
  );
}

const TIMINGS = '*/fct_engine_new_payload_by_el_client_hourly';

/** Hourly timings per node class, filtered as the API does */
const serveTimings = (nodeClasses: string[]): void =>
  server.use(
    http.get(TIMINGS, ({ request }) => {
      const nodeClass = new URL(request.url).searchParams.get('node_class_eq');
      return HttpResponse.json({
        fct_engine_new_payload_by_el_client_hourly: nodeClasses
          .filter(value => nodeClass === null || value === nodeClass)
          .map(value => ({ hour_start_date_time: 1790294400, node_class: value })),
      });
    })
  );

describe('useReferenceNodes', () => {
  it.each([
    [['', 'eip7870-block-builder'], true],
    [[''], false],
  ])('tells from the timings of node classes %j that a network has them: %s', async (nodeClasses, expected) => {
    serveTimings(nodeClasses);
    const { result } = renderHook(() => useReferenceNodes(), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.hasReferenceNodes).toBe(expected);
  });

  it('counts a network as having them while the read is pending', () => {
    server.use(http.get(TIMINGS, () => delay('infinite')));
    const { result } = renderHook(() => useReferenceNodes(), { wrapper });
    expect(result.current).toEqual({ hasReferenceNodes: true, isLoading: true });
  });

  it('counts a network as having them, and stops loading, when the read never answers', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      server.use(http.get(TIMINGS, () => delay('infinite')));
      const { result } = renderHook(() => useReferenceNodes(), { wrapper });
      await act(() => vi.advanceTimersByTimeAsync(12_000));
      expect(result.current).toEqual({ hasReferenceNodes: true, isLoading: false });
    } finally {
      vi.useRealTimers();
    }
  });

  it('counts a network as having them when the read fails', async () => {
    server.use(http.get(TIMINGS, () => HttpResponse.json({ message: 'unavailable' }, { status: 500 })));
    const { result } = renderHook(() => useReferenceNodes(), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false), { timeout: 4500 });
    expect(result.current.hasReferenceNodes).toBe(true);
  });

  it('does not go back to loading when another component reads it after a failure', async () => {
    server.use(http.get(TIMINGS, () => HttpResponse.json({ message: 'unavailable' }, { status: 500 })));
    const client = createQueryClient({ retry: false });
    const first = renderHook(() => useReferenceNodes(), { client, wrapper });
    await waitFor(() => expect(first.result.current.isLoading).toBe(false), { timeout: 4500 });
    const second = renderHook(() => useReferenceNodes(), { client, wrapper });
    expect(second.result.current).toEqual({ hasReferenceNodes: true, isLoading: false });
    expect(first.result.current.isLoading).toBe(false);
  });
});
