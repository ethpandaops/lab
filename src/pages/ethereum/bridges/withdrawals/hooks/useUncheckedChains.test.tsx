import { describe, expect, it, vi } from 'vitest';
import { http, HttpResponse } from 'msw';
import type { JSX, ReactNode } from 'react';

import type { FctOpWithdrawal } from '@/api/types.gen';
import { NetworkContext } from '@/contexts/NetworkContext';
import type { Network } from '@/hooks/useConfig/useConfig.types';
import { renderHook, server, waitFor } from '@/test-utils';

import { useUncheckedChains } from './useUncheckedChains';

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

const claim = (chain: string, time: number, sent: boolean | null, finalized = false): FctOpWithdrawal => ({
  chain,
  withdrawal_hash: `0x${chain}${time}`,
  last_proven_date_time: time,
  finalized,
  l2_sent: sent,
});

/** Answers as the API does: filtered, sorted and cut to the page */
function serve(claims: FctOpWithdrawal[]): void {
  server.use(
    http.get('*/fct_op_withdrawal', ({ request }) => {
      const params = new URL(request.url).searchParams;
      const [column, direction] = (params.get('order_by') ?? '').split(' ');
      const rows = claims
        .filter(
          row =>
            row.chain === params.get('chain_eq') &&
            (!params.has('finalized_eq') || params.get('finalized_eq') === String(row.finalized)) &&
            (row.last_proven_date_time ?? 0) < Number(params.get('last_proven_date_time_lt'))
        )
        .sort((a, b) =>
          column === 'last_proven_date_time'
            ? ((a.last_proven_date_time ?? 0) - (b.last_proven_date_time ?? 0)) * (direction === 'desc' ? -1 : 1)
            : 0
        );
      return HttpResponse.json({ fct_op_withdrawal: rows.slice(0, Number(params.get('page_size'))) });
    })
  );
}

describe('useUncheckedChains', () => {
  it('names the chains whose oldest open claim has no answer yet', async () => {
    serve([
      claim('base', 300, true),
      claim('base', 200, true),
      claim('base', 100, null),
      claim('op_mainnet', 300, null),
      claim('op_mainnet', 200, false),
      claim('op_mainnet', 50, null, true),
    ]);
    const { result } = renderHook(() => useUncheckedChains(['base', 'op_mainnet', 'unichain'], 400, true), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current).toEqual({ rows: ['base'], isLoading: false, error: null });
  });
});
