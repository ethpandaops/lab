import { describe, expect, it, vi } from 'vitest';
import { http, HttpResponse } from 'msw';
import type { JSX, ReactNode } from 'react';

import { NetworkContext } from '@/contexts/NetworkContext';
import type { Network } from '@/hooks/useConfig/useConfig.types';
import { renderHook, server, waitFor } from '@/test-utils';
import { createQueryClient } from '@/utils/query-client';

import { useScorecardRows } from './useScorecardRows';

const network: Network = {
  name: 'sepolia',
  display_name: 'Sepolia',
  chain_id: 11155111,
  genesis_time: 1655733600,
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

describe('useScorecardRows', () => {
  it('keeps a failing table and a table without rows to their own measures', async () => {
    server.use(
      http.get('/api/v1/:network/bounds', () =>
        HttpResponse.json({
          fct_execution_gas_used_daily: { min: 1, max: 2 },
          fct_execution_gas_limit_daily: { min: 1, max: 2 },
          fct_builder_performance_daily: { min: 1, max: 2 },
        })
      ),
      http.get('*/fct_execution_gas_used_daily', () =>
        HttpResponse.json({ fct_execution_gas_used_daily: [{ day_start_date: '2026-09-24', block_count: 7_000 }] })
      ),
      http.get('*/fct_execution_gas_limit_daily', () =>
        HttpResponse.json({ fct_execution_gas_limit_daily: [{ day_start_date: '2026-09-24', block_count: 7_000 }] })
      ),
      http.get('*/fct_builder_performance_daily', () => new HttpResponse(null, { status: 500 }))
    );

    const client = createQueryClient({ retry: false, retryDelay: 0 });
    const { result } = renderHook(() => useScorecardRows(['2026-09-24']), { wrapper, client });
    await waitFor(() => expect(result.current.states.builders).toBe('error'), { timeout: 5_000 });
    await waitFor(() => expect(result.current.states.gasUsed).toBe('ready'));

    expect(result.current.states.gasLimit).toBe('ready');
    expect(result.current.states.accessLists).toBe('missing');
    expect(result.current.rows.gasUsed).toHaveLength(1);
    expect(result.current.rows.builders).toEqual([]);
  });
});
