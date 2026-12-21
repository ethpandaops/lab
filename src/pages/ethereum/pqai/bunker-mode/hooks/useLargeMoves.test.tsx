import { describe, expect, it, vi } from 'vitest';
import { http, HttpResponse } from 'msw';
import type { JSX, ReactNode } from 'react';

import { NetworkContext } from '@/contexts/NetworkContext';
import type { Network } from '@/hooks/useConfig/useConfig.types';
import { renderHook, server, waitFor } from '@/test-utils';

import { useLargeMoves } from './useLargeMoves';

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

describe('useLargeMoves', () => {
  it("pages each day's never-signed holders down to 10,000 ETH and looks up the other day for the rest", async () => {
    const neverSigned: Record<string, { address: string; balance: string }[]> = {
      '2026-09-16': [
        { address: address(1), balance: wei(86_000) },
        { address: address(2), balance: wei(40_000) },
        { address: address(3), balance: wei(9_000) },
      ],
      '2026-12-14': [
        ...Array.from({ length: 1_200 }, (_, i) => ({ address: address(1_000 + i), balance: wei(1_000_000 - i) })),
        { address: address(2), balance: wei(5_000) },
      ],
    };
    const other: Record<string, Record<string, { balance: string; key_exposure: string }>> = {
      '2026-09-16': { [address(1_000)]: { balance: wei(30_000), key_exposure: 'signed' } },
      '2026-12-14': { [address(1)]: { balance: wei(86_000), key_exposure: 'signed' } },
    };
    server.use(
      http.get('*/fct_address_eth_balance_daily', ({ request }) => {
        const params = new URL(request.url).searchParams;
        const day = params.get('day_start_date_eq') ?? '';
        const wanted = params.get('address_in_values')?.split(',');
        if (wanted) {
          return HttpResponse.json({
            fct_address_eth_balance_daily: wanted.flatMap(a =>
              other[day]?.[a] ? [{ day_start_date: day, address: a, ...other[day][a] }] : []
            ),
          });
        }
        const offset = params.get('page_token') ? Number(atob(params.get('page_token') ?? '').split(':')[1]) : 0;
        return HttpResponse.json({
          fct_address_eth_balance_daily: (neverSigned[day] ?? [])
            .slice(offset, offset + Number(params.get('page_size')))
            .map(row => ({ ...row, day_start_date: day, key_exposure: 'never_signed' })),
        });
      })
    );

    const { result } = renderHook(() => useLargeMoves('2026-09-16', '2026-12-14'), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.error).toBeNull();
    expect(result.current.first.get(address(1))).toEqual({ exposure: 'never_signed', eth: 86_000 });
    expect(result.current.first.get(address(1_000))).toEqual({ exposure: 'signed', eth: 30_000 });
    expect(result.current.first.has(address(3))).toBe(false);
    expect(result.current.last.size).toBe(1_201);
    expect(result.current.last.get(address(1_199))).toEqual({ exposure: 'never_signed', eth: 1_000_000 - 199 });
    expect(result.current.last.get(address(1))).toEqual({ exposure: 'signed', eth: 86_000 });
    expect(result.current.last.has(address(2))).toBe(false);
  });
});
