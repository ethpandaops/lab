import { describe, expect, it, vi } from 'vitest';
import { http, HttpResponse } from 'msw';
import type { JSX, ReactNode } from 'react';

import { NetworkContext } from '@/contexts/NetworkContext';
import type { Network } from '@/hooks/useConfig/useConfig.types';
import { act, renderHook, server, waitFor } from '@/test-utils';
import { createQueryClient } from '@/utils/query-client';

import { useBuilderDays } from './useBuilderDays';

const network: Network = {
  name: 'sepolia',
  display_name: 'Sepolia',
  chain_id: 11155111,
  genesis_time: 1655733600,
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

const span = { from: '2026-09-20', to: '2026-09-22' };

describe('useBuilderDays', () => {
  it("reads every page of the builders' daily records and the registry for each day of the span", async () => {
    const tokens: (string | null)[] = [];
    let registryDays: string | null = null;
    server.use(
      http.get('*/fct_builder_performance_daily', ({ request }) => {
        const token = new URL(request.url).searchParams.get('page_token');
        tokens.push(token);
        return HttpResponse.json(
          token
            ? { fct_builder_performance_daily: [{ day_start_date: '2026-09-22', builder_index: 2, blocks_won: 5 }] }
            : {
                fct_builder_performance_daily: [{ day_start_date: '2026-09-20', builder_index: 1, blocks_won: 9 }],
                next_page_token: 'page-2',
              }
        );
      }),
      http.get('*/fct_builder_registry_daily', ({ request }) => {
        registryDays = new URL(request.url).searchParams.get('day_start_date_in_values');
        return HttpResponse.json({ fct_builder_registry_daily: [{ day_start_date: '2026-09-20' }] });
      }),
      http.get('*/dim_builder', () =>
        HttpResponse.json({ dim_builder: [{ builder_index: 12, operator: 'rbuilder.migalabs.eth' }] })
      )
    );

    const { result } = renderHook(() => useBuilderDays(span), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(tokens).toEqual([null, 'page-2']);
    expect(result.current.performance.map(r => r.builder_index)).toEqual([1, 2]);
    expect(registryDays).toBe('2026-09-20,2026-09-21,2026-09-22');
    expect(result.current.registry).toHaveLength(1);
    expect(result.current.builders.map(b => b.operator)).toEqual(['rbuilder.migalabs.eth']);
    expect(result.current.error).toBeNull();
  });

  it('names builders by index without an error when the API does not serve dim_builder', async () => {
    let calls = 0;
    server.use(
      http.get('*/fct_builder_performance_daily', () =>
        HttpResponse.json({ fct_builder_performance_daily: [{ day_start_date: '2026-09-20', builder_index: 1 }] })
      ),
      http.get('*/fct_builder_registry_daily', () => HttpResponse.json({ fct_builder_registry_daily: [] })),
      http.get('*/dim_builder', () => {
        calls++;
        return calls > 2 ? new Promise<never>(() => {}) : new HttpResponse(null, { status: 404 });
      })
    );

    const client = createQueryClient({ retry: false, retryDelay: 0 });
    const { result } = renderHook(() => useBuilderDays(span), { wrapper, client });
    await waitFor(() => expect(result.current.isLoading).toBe(false), { timeout: 5_000 });
    expect(result.current.performance).toHaveLength(1);
    expect(result.current.builders).toEqual([]);
    expect(result.current.error).toBeNull();
    expect(calls).toBe(2);

    act(() => void client.refetchQueries({ queryKey: ['builders', 'operators'] }));
    await waitFor(() => expect(calls).toBe(3));
    expect(result.current.isLoading).toBe(false);
  });

  it('waits for dim_builder, so builders never show by index before their operators', async () => {
    server.use(
      http.get('*/fct_builder_performance_daily', () =>
        HttpResponse.json({ fct_builder_performance_daily: [{ day_start_date: '2026-09-20', builder_index: 1 }] })
      ),
      http.get('*/fct_builder_registry_daily', () => HttpResponse.json({ fct_builder_registry_daily: [] })),
      http.get('*/dim_builder', () => new Promise<never>(() => {}))
    );

    const { result } = renderHook(() => useBuilderDays(span), { wrapper });
    await waitFor(() => expect(result.current.performance).toHaveLength(1));
    expect(result.current.isLoading).toBe(true);
  });

  it('gives up after a few retries when the API does not serve the table', async () => {
    let calls = 0;
    server.use(
      http.get('*/fct_builder_performance_daily', () => {
        calls++;
        return new HttpResponse(null, { status: 404 });
      }),
      http.get('*/fct_builder_registry_daily', () => HttpResponse.json({ fct_builder_registry_daily: [] })),
      http.get('*/dim_builder', () => HttpResponse.json({}))
    );

    const client = createQueryClient({ retry: false, retryDelay: 0 });
    const { result } = renderHook(() => useBuilderDays(span), { wrapper, client });
    await waitFor(() => expect(result.current.error).not.toBeNull(), { timeout: 5_000 });
    expect(calls).toBe(4);
  });

  it('reads nothing without a span', () => {
    const { result } = renderHook(() => useBuilderDays(null), { wrapper });
    expect(result.current.isLoading).toBe(false);
    expect(result.current.performance).toEqual([]);
  });
});
