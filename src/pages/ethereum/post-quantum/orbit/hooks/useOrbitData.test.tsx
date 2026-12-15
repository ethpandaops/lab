import { describe, expect, it, vi } from 'vitest';
import { http, HttpResponse } from 'msw';
import type { JSX, ReactNode } from 'react';

import { NetworkContext } from '@/contexts/NetworkContext';
import type { Network } from '@/hooks/useConfig/useConfig.types';
import { renderHook, server, waitFor } from '@/test-utils';
import { createQueryClient } from '@/utils/query-client';
import type { HolderView } from '@/pages/ethereum/post-quantum/orbit/constants';

import { useOrbitData } from './useOrbitData';

const network = (name: string): Network => ({
  name,
  display_name: name,
  chain_id: 1,
  genesis_time: 1606824000,
  genesis_delay: 0,
  forks: { consensus: {} },
});

const wrapperFor =
  (current: Network) =>
  ({ children }: { children: ReactNode }): JSX.Element => (
    <NetworkContext
      value={{ currentNetwork: current, setCurrentNetwork: vi.fn(), networks: [current], isLoading: false }}
    >
      {children}
    </NetworkContext>
  );

const GWEI = 1e9;

const BY_ORGANISATION: HolderView = { by: 'organisation', split: [], splitBy: 'operator_organisation' };

describe('useOrbitData', () => {
  it("reads the chosen core size's days up to the latest one recorded, without rows that hold no seats", async () => {
    const requests: URLSearchParams[] = [];
    server.use(
      http.get('*/fct_validator_top_n_by_attribution_daily', ({ request }) => {
        const params = new URL(request.url).searchParams;
        requests.push(params);
        if (params.get('page_size') === '1') {
          return HttpResponse.json({ fct_validator_top_n_by_attribution_daily: [{ day_start_date: '2026-12-14' }] });
        }
        return HttpResponse.json({
          fct_validator_top_n_by_attribution_daily: [
            {
              day_start_date: '2026-12-14',
              organisation: 'lido',
              operator_organisation: 'kiln',
              validator_count: 2,
              effective_balance: 4096 * GWEI,
              top_n_effective_balance: 8000 * GWEI,
              network_effective_balance: 9000 * GWEI,
              min_effective_balance: 1900 * GWEI,
            },
            { day_start_date: '2026-12-14', organisation: 'gone', validator_count: 0, top_n_effective_balance: 0 },
          ],
        });
      })
    );

    const { result } = renderHook(() => useOrbitData(7168, BY_ORGANISATION, 30), {
      wrapper: wrapperFor(network('mainnet')),
    });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.days).toEqual([
      {
        day: '2026-12-14',
        epoch: 0,
        coreEth: 8000,
        networkEth: 9000,
        minEth: 1900,
        entities: [{ entity: 'lido', seats: 2, coreEth: 4096, total: null }],
      },
    ]);
    const history = requests.find(r => r.get('page_size') === '10000');
    expect(history?.get('top_n_eq')).toBe('7168');
    expect(history?.get('validator_count_gt')).toBe('0');
    const days = history?.get('day_start_date_in_values')?.split(',') ?? [];
    expect(days.at(-1)).toBe('2026-12-14');
    expect(days).toHaveLength(31);
  });

  it('reads nothing on a network the core is not tracked on', () => {
    const { result } = renderHook(() => useOrbitData(6144, BY_ORGANISATION, 30), {
      wrapper: wrapperFor(network('hoodi')),
    });
    expect(result.current).toMatchObject({ supported: false, isLoading: false, days: [] });
  });

  it('reports a failed read while the app keeps retrying it, instead of loading forever', async () => {
    server.use(
      http.get('*/fct_validator_top_n_by_attribution_daily', () =>
        HttpResponse.json({ message: 'down' }, { status: 500 })
      )
    );
    const { result } = renderHook(() => useOrbitData(6144, BY_ORGANISATION, 30), {
      client: createQueryClient({ retryDelay: 60_000 }),
      wrapper: wrapperFor(network('mainnet')),
    });
    await waitFor(() => expect(result.current.error).not.toBeNull());
    expect(result.current.isLoading).toBe(false);
  });
});
