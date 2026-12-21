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
  it("pages the last day's balances, marks addresses under 1 ETH on the first day as new, and dates signed ones' last signing", async () => {
    const top = Array.from({ length: 250 }, (_, i) => ({
      day_start_date: '2026-12-08',
      address: address(i),
      balance: wei(100_000 - i),
      key_exposure: ['never_signed', 'signed', 'contract'][i % 3],
    }));
    const earlier: Record<string, string> = {
      [address(100)]: wei(90_000),
      [address(101)]: '500000000000000000',
      [address(103)]: wei(1),
    };
    const lastSigned = [
      { address: address(101), block_number: 10, block_date_time: 1_500_000_000 },
      { address: address(101), block_number: 20, block_date_time: 1_600_000_000 },
      { address: address(102), block_number: 30, block_date_time: 1_700_000_000 },
    ];
    const requests: URLSearchParams[] = [];
    server.use(
      http.get('*/fct_address_eth_balance_daily', ({ request }) => {
        const params = new URL(request.url).searchParams;
        requests.push(params);
        if (params.get('day_start_date_eq') === '2026-12-08') {
          const offset = params.get('page_token') ? Number(atob(params.get('page_token') ?? '').split(':')[1]) : 0;
          return HttpResponse.json({
            fct_address_eth_balance_daily: top.slice(offset, offset + Number(params.get('page_size'))),
          });
        }
        const wanted = params.get('address_in_values')?.split(',') ?? [];
        return HttpResponse.json({
          fct_address_eth_balance_daily: wanted.flatMap(a =>
            earlier[a] ? [{ day_start_date: '2026-09-10', address: a, balance: earlier[a] }] : []
          ),
        });
      }),
      http.get('*/int_address_last_signed', ({ request }) => {
        const params = new URL(request.url).searchParams;
        requests.push(params);
        const wanted = params.get('address_in_values')?.split(',') ?? [];
        return HttpResponse.json({ int_address_last_signed: lastSigned.filter(r => wanted.includes(r.address)) });
      })
    );

    const { result } = renderHook(() => useLargestAddresses('2026-12-08', '2026-09-10', 'all', 1, 100), { wrapper });
    await waitFor(() => expect(result.current.rows).toHaveLength(100));

    expect(result.current.rows[0]).toEqual({
      address: address(100),
      exposure: 'signed',
      eth: 99_900,
      ethFrom: 90_000,
      lastSigned: null,
    });
    expect(result.current.rows[1]).toMatchObject({ exposure: 'contract', ethFrom: null, lastSigned: null });
    expect(result.current.rows[2]).toMatchObject({ exposure: 'never_signed', ethFrom: null, lastSigned: null });
    expect(result.current.rows[3]).toMatchObject({ address: address(103), ethFrom: 1 });

    const topRequest = requests.find(p => p.get('day_start_date_eq') === '2026-12-08');
    expect(topRequest?.get('order_by')).toBe('balance desc');
    expect(topRequest?.get('page_size')).toBe('100');
    expect(topRequest?.has('key_exposure_eq')).toBe(false);
    const signedRequest = requests.find(p => p.has('address_in_values') && !p.has('day_start_date_eq'));
    expect(signedRequest?.get('address_in_values')?.split(',')).toEqual(
      top.slice(100, 200).flatMap(row => (row.key_exposure === 'signed' ? [row.address] : []))
    );
  });

  it('takes the latest signing when the table holds more than one for an address', async () => {
    server.use(
      http.get('*/fct_address_eth_balance_daily', () =>
        HttpResponse.json({
          fct_address_eth_balance_daily: [
            { day_start_date: '2026-12-08', address: address(1), balance: wei(5), key_exposure: 'signed' },
          ],
        })
      ),
      http.get('*/int_address_last_signed', () =>
        HttpResponse.json({
          int_address_last_signed: [
            { address: address(1), block_number: 20, block_date_time: 1_600_000_000 },
            { address: address(1), block_number: 10, block_date_time: 1_500_000_000 },
          ],
        })
      )
    );

    const { result } = renderHook(() => useLargestAddresses('2026-12-08', '2026-12-08', 'signed', 0, 100), {
      wrapper,
    });
    await waitFor(() => expect(result.current.rows).toHaveLength(1));
    expect(result.current.rows[0]).toMatchObject({ eth: 5, ethFrom: 5, lastSigned: 1_600_000_000 });
  });
});
