import { describe, expect, it, vi } from 'vitest';
import { http, HttpResponse } from 'msw';
import type { JSX, ReactNode } from 'react';

import { NetworkContext } from '@/contexts/NetworkContext';
import type { Network } from '@/hooks/useConfig/useConfig.types';
import { renderHook, server, waitFor } from '@/test-utils';
import { createQueryClient } from '@/utils/query-client';
import type { HolderView } from '@/pages/ethereum/post-quantum/orbit/constants';

import { useProposalsData } from './useProposalsData';

const network = (name: string): Network => ({
  name,
  display_name: name,
  chain_id: 1,
  genesis_time: 1606824000,
  genesis_delay: 0,
  forks: {
    consensus: {
      electra: { epoch: 364_032, min_client_versions: {} },
      gloas: { epoch: 505_600, min_client_versions: {} },
    },
  },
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

describe('useProposalsData', () => {
  it('reads the latest day of withdrawal addresses and counts active validators, exiting ones included', async () => {
    server.use(
      http.get('*/fct_validator_stake_by_withdrawal_address_daily', ({ request }) => {
        const params = new URL(request.url).searchParams;
        if (params.get('page_size') === '1') {
          return HttpResponse.json({
            fct_validator_stake_by_withdrawal_address_daily: [{ day_start_date: '2026-12-15' }],
          });
        }
        expect(params.get('day_start_date_eq')).toBe('2026-12-15');
        return HttpResponse.json({
          fct_validator_stake_by_withdrawal_address_daily: [
            {
              organisation: 'binance',
              operator_organisation: 'binance',
              validator_count: 3,
              effective_balance: 6000 * GWEI,
              large_effective_balances: [2048 * GWEI],
            },
            { organisation: 'gone', validator_count: 0, effective_balance: 0, large_effective_balances: [] },
          ],
        });
      }),
      http.get('*/fct_validator_count_by_credential_type_daily', () =>
        HttpResponse.json({
          fct_validator_count_by_credential_type_daily: [
            {
              day_start_date: '2026-12-14',
              credential_type: '0x02',
              active_validator_count: 100,
              active_effective_balance: 300 * GWEI,
              exiting_validator_count: 10,
            },
            {
              day_start_date: '2026-12-14',
              credential_type: '0x01',
              active_validator_count: 50,
              active_effective_balance: 700 * GWEI,
              exiting_validator_count: 0,
            },
            {
              day_start_date: '2026-12-13',
              credential_type: '0x02',
              active_validator_count: 999,
              active_effective_balance: 200 * GWEI,
              exiting_validator_count: 0,
            },
          ],
        })
      )
    );

    const { result } = renderHook(() => useProposalsData(BY_ORGANISATION), { wrapper: wrapperFor(network('mainnet')) });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current).toMatchObject({
      day: '2026-12-15',
      validators: 150,
      groups: [
        {
          entity: 'binance',
          organisation: 'binance',
          validators: 3,
          eth: 6000,
          compoundingValidators: 0,
          largeEth: [2048],
        },
      ],
    });
  });

  it('reports a failed read while the app keeps retrying it, instead of loading forever', async () => {
    server.use(
      http.get('*/fct_validator_stake_by_withdrawal_address_daily', () =>
        HttpResponse.json({ message: 'down' }, { status: 500 })
      ),
      http.get('*/fct_validator_count_by_credential_type_daily', () =>
        HttpResponse.json({ fct_validator_count_by_credential_type_daily: [] })
      )
    );
    const { result } = renderHook(() => useProposalsData(BY_ORGANISATION), {
      client: createQueryClient({ retryDelay: 60_000 }),
      wrapper: wrapperFor(network('mainnet')),
    });
    await waitFor(() => expect(result.current.error).not.toBeNull());
    expect(result.current.isLoading).toBe(false);
  });
});
