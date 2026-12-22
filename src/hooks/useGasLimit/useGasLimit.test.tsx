import { describe, expect, it } from 'vitest';
import { http, HttpResponse } from 'msw';
import { type JSX, type ReactNode, useState } from 'react';

import { NetworkContext } from '@/contexts/NetworkContext';
import type { Network } from '@/hooks/useConfig/useConfig.types';
import { useNetwork } from '@/hooks/useNetwork';
import { act, renderHook, server, waitFor } from '@/test-utils';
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

const mainnet: Network = { ...network, name: 'mainnet', display_name: 'Mainnet' };

function Networks({ children }: { children: ReactNode }): JSX.Element {
  const [currentNetwork, setCurrentNetwork] = useState(network);
  return (
    <NetworkContext value={{ currentNetwork, setCurrentNetwork, networks: [network, mainnet], isLoading: false }}>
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
    const { result } = renderHook(() => useGasLimit(), {
      wrapper: Networks,
      client: createQueryClient({ retryDelay: 60_000 }),
    });
    expect(result.current).toEqual({ gasLimit: undefined, isUnavailable: false });
    await waitFor(() => expect(result.current).toEqual(expected));
  });

  it('drops the previous network’s limit on a switch', async () => {
    server.use(http.get('*/fct_execution_gas_limit_hourly', () => rows([{ max_gas_limit: 200_000_000 }])));
    const { result } = renderHook(() => ({ ...useGasLimit(), switchTo: useNetwork().setCurrentNetwork }), {
      wrapper: Networks,
    });
    await waitFor(() => expect(result.current.gasLimit).toBe(200_000_000));

    server.use(http.get('*/fct_execution_gas_limit_hourly', () => rows([{ max_gas_limit: 60_000_000 }])));
    act(() => result.current.switchTo(mainnet));
    expect(result.current.gasLimit).toBeUndefined();
    await waitFor(() => expect(result.current.gasLimit).toBe(60_000_000));
  });
});
