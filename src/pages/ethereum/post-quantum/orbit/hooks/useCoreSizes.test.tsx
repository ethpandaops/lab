import { describe, expect, it, vi } from 'vitest';
import { http, HttpResponse } from 'msw';
import type { JSX, ReactNode } from 'react';

import type { FctValidatorTopNByAttributionDaily } from '@/api/types.gen';

import { NetworkContext } from '@/contexts/NetworkContext';
import type { Network } from '@/hooks/useConfig/useConfig.types';
import { renderHook, server, waitFor } from '@/test-utils';
import { createQueryClient } from '@/utils/query-client';
import type { HolderView } from '@/pages/ethereum/post-quantum/orbit/constants';

import { useCoreSizes } from './useCoreSizes';

const mainnet: Network = {
  name: 'mainnet',
  display_name: 'mainnet',
  chain_id: 1,
  genesis_time: 1606824000,
  genesis_delay: 0,
  forks: { consensus: {} },
};

const wrapper = ({ children }: { children: ReactNode }): JSX.Element => (
  <NetworkContext
    value={{ currentNetwork: mainnet, setCurrentNetwork: vi.fn(), networks: [mainnet], isLoading: false }}
  >
    {children}
  </NetworkContext>
);

const GWEI = 1e9;
const BY_ORGANISATION: HolderView = { by: 'organisation', split: [], splitBy: 'operator_organisation' };

const row = (day: string, topN: number, organisation: string, seats: number): FctValidatorTopNByAttributionDaily => ({
  day_start_date: day,
  epoch: 1,
  top_n: topN,
  organisation,
  operator_organisation: 'unknown',
  validator_count: seats,
  effective_balance: seats * 2048 * GWEI,
  top_n_effective_balance: topN * 2048 * GWEI,
  network_effective_balance: 44_000_000 * GWEI,
  min_effective_balance: 1900 * GWEI,
});

describe('useCoreSizes', () => {
  it('reads the other core sizes on the first and last day of the range only', async () => {
    const requests: URLSearchParams[] = [];
    server.use(
      http.get('*/fct_validator_top_n_by_attribution_daily', ({ request }) => {
        requests.push(new URL(request.url).searchParams);
        return HttpResponse.json({
          fct_validator_top_n_by_attribution_daily: [
            row('2026-11-20', 7168, 'lido', 2000),
            row('2026-12-20', 7168, 'lido', 2600),
            row('2026-11-20', 8192, 'lido', 2100),
            row('2026-12-20', 8192, 'lido', 2700),
          ],
        });
      })
    );
    const { result } = renderHook(() => useCoreSizes(6144, BY_ORGANISATION, '2026-11-20', '2026-12-20'), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(requests[0]?.get('top_n_in_values')).toBe('7168,8192');
    expect(requests[0]?.get('day_start_date_in_values')).toBe('2026-11-20,2026-12-20');
    expect(result.current.spans[7168]?.start.entities[0]?.seats).toBe(2000);
    expect(result.current.spans[7168]?.today.entities[0]?.seats).toBe(2600);
    expect(result.current.spans[8192]?.today).toMatchObject({ day: '2026-12-20', minEth: 1900 });
    expect(result.current.spans[6144]).toBeUndefined();
  });

  it('reports a failed read while the app keeps retrying it, instead of loading forever', async () => {
    server.use(
      http.get('*/fct_validator_top_n_by_attribution_daily', () =>
        HttpResponse.json({ message: 'down' }, { status: 500 })
      )
    );
    const { result } = renderHook(() => useCoreSizes(6144, BY_ORGANISATION, '2026-11-20', '2026-12-20'), {
      client: createQueryClient({ retryDelay: 60_000 }),
      wrapper,
    });
    await waitFor(() => expect(result.current.error).not.toBeNull());
    expect(result.current.isLoading).toBe(false);
  });
});
