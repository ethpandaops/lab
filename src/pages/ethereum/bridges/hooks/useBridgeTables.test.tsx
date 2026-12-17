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

const TABLES = ['fct_bridge_escrow_balance_daily', 'int_op_dispute_game'];

describe('useBridgeTables', () => {
  it('is ready when any of the tables has rows, and says which', async () => {
    server.use(
      http.get('*/api/v1/mainnet/bounds', () => HttpResponse.json({ int_op_dispute_game: { min: 1, max: 2 } }))
    );
    const { result } = renderHook(() => useBridgeTables(TABLES), { wrapper });
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.has('int_op_dispute_game')).toBe(true);
    expect(result.current.has('fct_bridge_escrow_balance_daily')).toBe(false);
  });

  it('says a table is current only once it reaches within a day of the newest indexed block', async () => {
    server.use(
      http.get('*/api/v1/mainnet/bounds', () =>
        HttpResponse.json({
          int_op_dispute_game: { min: 1, max: 24_000_000 },
          fct_bridge_escrow_balance_daily: { min: 1, max: 23_992_800 },
          fct_layerzero_packet_daily: { min: 1, max: 23_992_799 },
        })
      )
    );
    const { result } = renderHook(() => useBridgeTables(TABLES), { wrapper });
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.current('fct_bridge_escrow_balance_daily')).toBe(true);
    expect(result.current.current('fct_layerzero_packet_daily')).toBe(false);
  });

  it('says a rollup’s days are whole only once its sources reach the start of today', async () => {
    server.use(
      http.get('*/api/v1/mainnet/bounds', () =>
        HttpResponse.json({
          int_op_dispute_game: { min: 1, max: 24_000_000 },
          int_lighter_batch: { min: 1, max: 23_999_700 },
        })
      )
    );
    const { result } = renderHook(() => useBridgeTables(TABLES), { wrapper });
    await waitFor(() => expect(result.current.status).toBe('ready'));
    const at = (time: string): number => Date.parse(`2026-12-17T${time}Z`);
    expect(result.current.current('int_lighter_batch')).toBe(true);
    expect(result.current.daysWhole(['int_lighter_batch'], at('00:30:00'))).toBe(false);
    expect(result.current.daysWhole(['int_lighter_batch', 'int_op_dispute_game'], at('02:00:00'))).toBe(true);
    expect(result.current.daysWhole(['int_lighter_batch', 'int_lighter_withdrawal'], at('02:00:00'))).toBe(false);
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
