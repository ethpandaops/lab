import { describe, expect, it, vi } from 'vitest';
import { http, HttpResponse } from 'msw';
import type { JSX, ReactNode } from 'react';

import { NetworkContext } from '@/contexts/NetworkContext';
import type { Network } from '@/hooks/useConfig/useConfig.types';
import { renderHook, server, waitFor } from '@/test-utils';

import { useLargestAddresses } from './useLargestAddresses';

const network: Network = {
  name: 'mainnet',
  display_name: 'Mainnet',
  chain_id: 1,
  genesis_time: 1606824000,
  genesis_delay: 0,
  forks: { consensus: {} },
};

const wei = (eth: number): string => `${BigInt(eth) * 10n ** 18n}`;
const address = (i: number): string => `0x${i.toString(16).padStart(40, '0')}`;

function wrapper({ children }: { children: ReactNode }): JSX.Element {
  return (
    <NetworkContext
      value={{ currentNetwork: network, setCurrentNetwork: vi.fn(), networks: [network], isLoading: false }}
    >
      {children}
    </NetworkContext>
  );
}

describe('useLargestAddresses', () => {
  it("ranks the last day's balances and marks addresses under 1 ETH on the first day as new", async () => {
    const top = Array.from({ length: 150 }, (_, i) => ({
      day_start_date: '2026-12-08',
      address: address(i),
      balance: wei(100_000 - i),
      key_exposure: i % 2 ? 'signed' : 'never_signed',
    }));
    const earlier: Record<string, string> = {
      [address(0)]: wei(90_000),
      [address(1)]: '500000000000000000',
      [address(3)]: wei(1),
      [address(120)]: wei(120_000),
    };
    const requests: URLSearchParams[] = [];
    server.use(
      http.get('*/fct_address_eth_balance_daily', ({ request }) => {
        const params = new URL(request.url).searchParams;
        requests.push(params);
        if (params.get('day_start_date_eq') === '2026-12-08') {
          return HttpResponse.json({
            fct_address_eth_balance_daily: top.slice(0, Number(params.get('page_size'))),
          });
        }
        const wanted = params.get('address_in_values')?.split(',') ?? [];
        return HttpResponse.json({
          fct_address_eth_balance_daily: wanted.flatMap(a =>
            earlier[a] ? [{ day_start_date: '2026-09-10', address: a, balance: earlier[a] }] : []
          ),
        });
      })
    );

    const { result } = renderHook(() => useLargestAddresses('2026-12-08', '2026-09-10', 'all', 150), { wrapper });
    await waitFor(() => expect(result.current.rows).toHaveLength(150));

    expect(result.current.rows[0]).toEqual({
      address: address(0),
      exposure: 'never_signed',
      eth: 100_000,
      ethFrom: 90_000,
    });
    expect(result.current.rows[1]?.ethFrom).toBeNull();
    expect(result.current.rows[2]?.ethFrom).toBeNull();
    expect(result.current.rows[3]?.ethFrom).toBe(1);
    expect(result.current.rows[120]?.ethFrom).toBe(120_000);

    const topRequest = requests.find(p => p.get('day_start_date_eq') === '2026-12-08');
    expect(topRequest?.get('order_by')).toBe('balance desc');
    expect(topRequest?.has('key_exposure_eq')).toBe(false);
    const batches = requests.filter(p => p.get('day_start_date_eq') === '2026-09-10');
    expect(batches.map(p => p.get('address_in_values')?.split(',').length).sort()).toEqual([100, 50]);
  });
});
