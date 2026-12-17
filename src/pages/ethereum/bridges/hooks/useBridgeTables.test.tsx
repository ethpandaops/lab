import { describe, expect, it, vi } from 'vitest';
import { http, HttpResponse } from 'msw';
import type { JSX, ReactNode } from 'react';

import { NetworkContext } from '@/contexts/NetworkContext';
import type { Network } from '@/hooks/useConfig/useConfig.types';
import { renderHook, server, waitFor } from '@/test-utils';

import { useBridgeTables } from './useBridgeTables';

const network: Network = {
  name: 'mainnet',
  display_name: 'Mainnet',
  chain_id: 1,
  genesis_time: 1606824023,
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

const TABLES = ['fct_bridge_escrow_balance_daily', 'int_bridge_contract_change'];

describe('useBridgeTables', () => {
  it('is ready when any of the tables has rows, and says which', async () => {
    server.use(
      http.get('*/api/v1/mainnet/bounds', () => HttpResponse.json({ int_bridge_contract_change: { min: 1, max: 2 } }))
    );
    const { result } = renderHook(() => useBridgeTables(TABLES), { wrapper });
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.has('int_bridge_contract_change')).toBe(true);
    expect(result.current.has('fct_bridge_escrow_balance_daily')).toBe(false);
  });

  it('is missing on a network whose bounds list none of the tables', async () => {
    server.use(http.get('*/api/v1/mainnet/bounds', () => HttpResponse.json({ fct_block: { min: 1, max: 2 } })));
    const { result } = renderHook(() => useBridgeTables(TABLES), { wrapper });
    await waitFor(() => expect(result.current.status).toBe('missing'));
  });

  it('reports an error, not missing data, when the bounds can’t be read', async () => {
    server.use(http.get('*/api/v1/mainnet/bounds', () => HttpResponse.json({ error: 'down' }, { status: 500 })));
    const { result } = renderHook(() => useBridgeTables(TABLES), { wrapper });
    await waitFor(() => expect(result.current.status).toBe('error'));
  });
});
