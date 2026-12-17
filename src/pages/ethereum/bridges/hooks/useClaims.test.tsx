import { describe, expect, it, vi } from 'vitest';
import { http, HttpResponse } from 'msw';
import type { JSX, ReactNode } from 'react';

import { NetworkContext } from '@/contexts/NetworkContext';
import type { Network } from '@/hooks/useConfig/useConfig.types';
import { renderHook, server, waitFor } from '@/test-utils';

import { useClaims } from './useClaims';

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

describe('useClaims', () => {
  it('reads games and assertions over the window, naming the leading key cbt-api requires, and merges them oldest first', async () => {
    const windows: (string | null)[][] = [];
    server.use(
      http.get('*/fct_op_dispute_game', ({ request }) => {
        const params = new URL(request.url).searchParams;
        windows.push([
          params.get('factory_ne'),
          params.get('created_date_time_gte'),
          params.get('created_date_time_lt'),
        ]);
        return HttpResponse.json({
          fct_op_dispute_game: [
            { chain: 'base', game_address: '0xg2', created_date_time: 300 },
            { chain: 'base', game_address: '0xg1', created_date_time: 100 },
          ],
        });
      }),
      http.get('*/fct_arbitrum_assertion', ({ request }) => {
        const params = new URL(request.url).searchParams;
        windows.push([params.get('chain_ne'), params.get('block_date_time_gte'), params.get('block_date_time_lt')]);
        return HttpResponse.json({
          fct_arbitrum_assertion: [{ chain: 'arbitrum_one', assertion_hash: '0xa', block_date_time: 200 }],
        });
      })
    );
    const { result } = renderHook(() => useClaims(100, 400, { games: true, assertions: true }), { wrapper });
    await waitFor(() => expect(result.current.claims).toHaveLength(3));

    expect(windows).toEqual([
      ['', '100', '400'],
      ['', '100', '400'],
    ]);
    expect(result.current.claims.map(claim => claim.id)).toEqual(['0xg1', '0xa', '0xg2']);
  });

  it('reads only the tables it is allowed to', async () => {
    const read = vi.fn();
    server.use(
      http.get('*/fct_op_dispute_game', () => {
        read();
        return HttpResponse.json({ fct_op_dispute_game: [] });
      }),
      http.get('*/fct_arbitrum_assertion', () =>
        HttpResponse.json({
          fct_arbitrum_assertion: [{ chain: 'arbitrum_one', assertion_hash: '0xa', block_date_time: 200 }],
        })
      )
    );
    const { result } = renderHook(() => useClaims(100, 400, { games: false, assertions: true }), { wrapper });
    await waitFor(() => expect(result.current.claims).toHaveLength(1));

    expect(read).not.toHaveBeenCalled();
  });
});
