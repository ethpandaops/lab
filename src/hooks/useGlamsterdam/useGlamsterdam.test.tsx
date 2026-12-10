import { beforeEach, describe, expect, it, vi } from 'vitest';
import { http, HttpResponse } from 'msw';
import { type JSX, type ReactNode } from 'react';

import { NetworkContext } from '@/contexts/NetworkContext';
import type { Network } from '@/hooks/useConfig/useConfig.types';
import { renderHook, server, waitFor } from '@/test-utils';
import { NOW_MS } from '@/test-utils/time';
import { useGlamsterdam } from './useGlamsterdam';

// NOW_MS is 2026-09-26 12:00 UTC
const forkAt = (iso: string): Network['forks'] => ({
  consensus: { gloas: { epoch: 1, timestamp: Date.parse(iso) / 1000 } },
});
const sepolia: Network = {
  name: 'sepolia',
  display_name: 'Sepolia',
  chain_id: 11155111,
  genesis_time: 1655733600,
  genesis_delay: 0,
  forks: forkAt('2026-09-16T13:53:36Z'),
};
const mainnet: Network = { ...sepolia, name: 'mainnet', display_name: 'Mainnet', forks: { consensus: {} } };

const wrapper = (network: Network) =>
  function Wrapper({ children }: { children: ReactNode }): JSX.Element {
    return (
      <NetworkContext
        value={{ currentNetwork: network, setCurrentNetwork: vi.fn(), networks: [network], isLoading: false }}
      >
        {children}
      </NetworkContext>
    );
  };

const serveBounds = (tables: string[]): void => {
  server.use(
    http.get('/api/v1/:network/bounds', () =>
      HttpResponse.json(Object.fromEntries(tables.map(t => [t, { min: 1, max: 2 }])))
    )
  );
};

describe('useGlamsterdam', () => {
  beforeEach(() => {
    vi.spyOn(Date, 'now').mockReturnValue(NOW_MS);
  });

  it('is pending until every table the page reads has rows', async () => {
    serveBounds(['fct_builder_performance_daily']);
    const { result } = renderHook(
      () => useGlamsterdam(['fct_builder_performance_daily', 'fct_builder_registry_daily']),
      { wrapper: wrapper(sepolia) }
    );
    expect(result.current.status).toBe('loading');
    await waitFor(() => expect(result.current.status).toBe('pending'));
    expect(result.current.activation?.day).toBe('2026-09-16');
  });

  it('is ready once they all have rows', async () => {
    serveBounds(['fct_builder_performance_daily', 'fct_builder_registry_daily']);
    const { result } = renderHook(
      () => useGlamsterdam(['fct_builder_performance_daily', 'fct_builder_registry_daily']),
      { wrapper: wrapper(sepolia) }
    );
    await waitFor(() => expect(result.current.status).toBe('ready'));
  });

  it('is unscheduled on a network whose config has no Gloas fork, whatever its tables hold', async () => {
    serveBounds(['fct_builder_performance_daily']);
    const { result } = renderHook(() => useGlamsterdam(['fct_builder_performance_daily']), {
      wrapper: wrapper(mainnet),
    });
    await waitFor(() => expect(result.current.status).toBe('unscheduled'));
    expect(result.current.activation).toBeNull();
  });

  it('is scheduled until a complete day after the fork has ended, whatever its tables hold', async () => {
    serveBounds(['fct_builder_performance_daily']);
    for (const iso of ['2026-09-30T19:12:24Z', '2026-09-26T08:00:00Z', '2026-09-25T19:12:24Z']) {
      const { result } = renderHook(() => useGlamsterdam(['fct_builder_performance_daily']), {
        wrapper: wrapper({ ...sepolia, forks: forkAt(iso) }),
      });
      await waitFor(() => expect(result.current.status).toBe('scheduled'));
    }
  });

  it('is ready once the day after the fork has ended', async () => {
    serveBounds(['fct_builder_performance_daily']);
    const { result } = renderHook(() => useGlamsterdam(['fct_builder_performance_daily']), {
      wrapper: wrapper({ ...sepolia, forks: forkAt('2026-09-24T19:12:24Z') }),
    });
    await waitFor(() => expect(result.current.status).toBe('ready'));
  });
});
