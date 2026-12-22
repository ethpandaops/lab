import { describe, expect, it, vi } from 'vitest';
import { http, HttpResponse } from 'msw';
import type { JSX, ReactNode } from 'react';

import { NetworkContext } from '@/contexts/NetworkContext';
import type { Network } from '@/hooks/useConfig/useConfig.types';
import { renderHook, server, waitFor } from '@/test-utils';
import { createQueryClient } from '@/utils/query-client';

import { useGasLimit } from './useGasLimit';

const network: Network = {
  name: 'hoodi',
  display_name: 'Hoodi',
  chain_id: 560048,
  genesis_time: 1742213400,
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

const rows = (data: object[]): HttpResponse<{ fct_execution_gas_limit_hourly: object[] }> =>
  HttpResponse.json({ fct_execution_gas_limit_hourly: data });

describe('useGasLimit', () => {
  it.each([
    [
      'the highest limit of the latest hour',
      () => rows([{ avg_gas_limit: 69_000_000, max_gas_limit: 75_000_000 }]),
      { gasLimit: 75_000_000, isUnavailable: false },
    ],
    ['no limit on a network without rows', () => rows([]), { gasLimit: undefined, isUnavailable: true }],
    [
      'no limit while a failed read waits to retry',
      () => new HttpResponse(null, { status: 500 }),
      { gasLimit: undefined, isUnavailable: true },
    ],
  ])('returns %s', async (_, respond, expected) => {
    server.use(http.get('*/fct_execution_gas_limit_hourly', respond));
    const { result } = renderHook(() => useGasLimit(), { wrapper, client: createQueryClient({ retryDelay: 60_000 }) });
    expect(result.current).toEqual({ gasLimit: undefined, isUnavailable: false });
    await waitFor(() => expect(result.current).toEqual(expected));
  });
});
