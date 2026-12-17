import { describe, expect, it, vi } from 'vitest';
import { http, HttpResponse } from 'msw';
import type { JSX, ReactNode } from 'react';

import { fctLayerzeroPacketDailyServiceList } from '@/api/sdk.gen';
import type { FctLayerzeroPacketDaily } from '@/api/types.gen';
import { NetworkContext } from '@/contexts/NetworkContext';
import type { Network } from '@/hooks/useConfig/useConfig.types';
import { renderHook, server, waitFor } from '@/test-utils';

import { useDailyRows } from './useDailyRows';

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

const days = Array.from({ length: 91 }, (_, i) => new Date(Date.UTC(2026, 8, 17 + i)).toISOString().slice(0, 10));

describe('useDailyRows', () => {
  it('reads 91 days in requests of at most 50 days and returns every row oldest first', async () => {
    const requested: string[][] = [];
    server.use(
      http.get('*/fct_layerzero_packet_daily', ({ request }) => {
        const chunk = new URL(request.url).searchParams.get('day_start_date_in_values')?.split(',') ?? [];
        requested.push(chunk);
        return HttpResponse.json({
          fct_layerzero_packet_daily: [...chunk].reverse().map(day => ({ day_start_date: day })),
        });
      })
    );
    const { result } = renderHook(
      () =>
        useDailyRows<FctLayerzeroPacketDaily>(
          fctLayerzeroPacketDailyServiceList,
          'fct_layerzero_packet_daily',
          days,
          {},
          true
        ),
      { wrapper }
    );
    await waitFor(() => expect(result.current.rows).toHaveLength(91));

    expect(requested.every(chunk => chunk.length <= 50)).toBe(true);
    expect(result.current.rows.map(row => row.day_start_date)).toEqual(days);
  });

  it('reads nothing while disabled', () => {
    const { result } = renderHook(
      () =>
        useDailyRows<FctLayerzeroPacketDaily>(
          fctLayerzeroPacketDailyServiceList,
          'fct_layerzero_packet_daily',
          days,
          {},
          false
        ),
      { wrapper }
    );
    expect(result.current).toEqual({ rows: [], isLoading: false, error: null });
  });
});
