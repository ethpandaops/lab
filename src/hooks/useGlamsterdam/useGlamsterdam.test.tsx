import { describe, expect, it, vi } from 'vitest';
import { http, HttpResponse } from 'msw';
import { type JSX, type ReactNode } from 'react';

import { NetworkContext } from '@/contexts/NetworkContext';
import type { Network } from '@/hooks/useConfig/useConfig.types';
import { renderHook, server, waitFor } from '@/test-utils';
import { useGlamsterdam } from './useGlamsterdam';

const sepolia: Network = {
  name: 'sepolia',
  display_name: 'Sepolia',
  chain_id: 11155111,
  genesis_time: 1655733600,
  genesis_delay: 0,
  forks: { consensus: { gloas: { epoch: 353024, timestamp: 1791294816 } } },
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
  it('is pending until every table the page reads has rows', async () => {
    serveBounds(['fct_builder_performance_daily']);
    const { result } = renderHook(
      () => useGlamsterdam(['fct_builder_performance_daily', 'fct_builder_registry_daily']),
      { wrapper: wrapper(sepolia) }
    );
    expect(result.current.status).toBe('loading');
    await waitFor(() => expect(result.current.status).toBe('pending'));
    expect(result.current.activation?.day).toBe('2026-10-06');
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
});
