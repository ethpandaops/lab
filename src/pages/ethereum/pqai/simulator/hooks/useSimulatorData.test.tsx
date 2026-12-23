import { beforeEach, describe, expect, it, vi } from 'vitest';
import { http, HttpResponse, type HttpHandler, type JsonBodyType } from 'msw';
import type { JSX, ReactNode } from 'react';

import { NetworkContext } from '@/contexts/NetworkContext';
import type { Network } from '@/hooks/useConfig/useConfig.types';
import { renderHook, server, waitFor } from '@/test-utils';
import { createQueryClient } from '@/utils/query-client';

import { useSimulatorData } from './useSimulatorData';

const GWEI = 1e9;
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

/** Answers a table's requests with its rows for the day asked for, and records what was asked */
function table(name: string, rows: (params: URLSearchParams) => JsonBodyType[], asked: URLSearchParams[]): HttpHandler {
  return http.get(`*/${name}`, ({ request }) => {
    const params = new URL(request.url).searchParams;
    asked.push(params);
    return HttpResponse.json({ [name]: rows(params) });
  });
}

const ADDRESSES = 'fct_validator_stake_by_withdrawal_address_daily';
const QUEUES = 'fct_validator_queue_by_withdrawal_address_daily';
const EXITS = 'fct_validator_exit_by_entity_daily';
const CORES = 'fct_validator_top_n_by_attribution_daily';
/** The last one isn't over at NOW */
const RECORDED = ['2026-12-20', '2026-12-21', '2026-12-22'];
const NOW = Date.UTC(2026, 11, 22, 9);
const key = { withdrawal_address: '0x1', organisation: 'a', operator_organisation: 'a', operator: 'a' };

function serve(asked: Record<string, URLSearchParams[]>): void {
  const log = (name: string): URLSearchParams[] => (asked[name] ??= []);
  server.use(
    table(
      ADDRESSES,
      params => {
        const day = params.get('day_start_date_eq');
        const days = day
          ? RECORDED.filter(d => d === day)
          : RECORDED.filter(d => d !== params.get('day_start_date_ne')).reverse();
        return days.map(day_start_date => ({
          ...key,
          day_start_date,
          epoch: 5,
          validator_count: 10,
          effective_balance: 320 * GWEI,
          large_effective_balances: [],
        }));
      },
      log(ADDRESSES)
    ),
    table(
      'fct_validator_stake_by_entity_daily',
      () => [
        {
          organisation: 'a',
          operator_organisation: 'a',
          credential_type: '0x01',
          active_validator_count: 10,
          active_effective_balance: 320 * GWEI,
        },
        {
          organisation: 'a',
          operator_organisation: 'a',
          credential_type: '0x00',
          active_validator_count: 3,
          active_effective_balance: 96 * GWEI,
        },
      ],
      log('entities')
    ),
    table(CORES, () => [{ organisation: 'a', top_n: 7168, day_start_date: '2026-12-21' }], log(CORES)),
    table(
      'dim_validator_label',
      params => [{ role: params.get('role_eq'), label: 'a', kind: 'exchange' }],
      log('labels')
    ),
    table(
      'fct_validator_consolidation_by_entity_daily',
      () => [{ organisation: 'a', operator_organisation: 'a', consolidated_effective_balance: 64 * GWEI }],
      log('consolidations')
    ),
    table(
      'fct_validator_consolidation_daily',
      () => [{ queued_effective_balance: 6000 * GWEI }, { queued_effective_balance: 3000 * GWEI }],
      log('requests')
    ),
    table(
      'fct_validator_operation_daily',
      () => [
        { operation: 'deposit', amount: 5000 * GWEI },
        { operation: 'top_up', amount: 1000 * GWEI },
      ],
      log('operations')
    ),
    table(QUEUES, () => [{ ...key, epoch: 5, exit_count: 4, exit_effective_balance: 128 * GWEI }], log(QUEUES)),
    table(
      EXITS,
      () => [{ voluntary_exit_effective_balance: 600 * GWEI, exit_request_effective_balance: 0 }],
      log(EXITS)
    )
  );
}

describe('useSimulatorData', () => {
  beforeEach(() => {
    vi.spyOn(Date, 'now').mockReturnValue(NOW);
  });

  it("reads the latest day with its queues, and the month before it for stake's pace", async () => {
    const asked: Record<string, URLSearchParams[]> = {};
    serve(asked);
    const { result } = renderHook(() => useSimulatorData(null), { wrapper: wrapperFor(network('mainnet')) });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current).toMatchObject({
      day: '2026-12-21',
      today: { validators: 13, cores: [{ top_n: 7168 }], stake: [{ owner: 'a', validators: 10 }, { validators: 3 }] },
      glamsterdam: { day: '2027-01-26', expected: true },
      withQueues: true,
      supported: true,
      error: null,
      input: {
        groups: [{ organisation: 'a', smallCount: 6, smallEth: 192 }],
        paces: [{ organisation: 'a', consolidatingEth: 300 }],
        depositedPerDay: 200,
        exitedPerDay: 20,
      },
    });
    const days = asked[EXITS]?.[0]?.get('day_start_date_in_values')?.split(',') ?? [];
    expect([days[0], days.at(-1), days.length]).toEqual(['2026-11-22', '2026-12-21', 30]);
    expect(asked[QUEUES]?.[0]?.get('day_start_date_eq')).toBe('2026-12-21');
    expect(asked[CORES]?.[0]?.get('day_start_date_in_values')).toBe('2026-12-20,2026-12-21');
  });

  it("reads the day a link asks for, or the latest one when it isn't recorded or isn't over", async () => {
    serve({});
    const { result, rerender } = renderHook(({ day }) => useSimulatorData(day), {
      wrapper: wrapperFor(network('mainnet')),
      initialProps: { day: '2026-12-20' },
    });
    await waitFor(() => expect(result.current.input).not.toBeNull());
    expect(result.current.day).toBe('2026-12-20');

    for (const day of ['2025-01-01', '2026-12-22']) {
      rerender({ day });
      await waitFor(() => expect(result.current.day).toBe('2026-12-21'));
    }
  });

  it('goes on without the queues when their tables are missing', async () => {
    serve({});
    const missing = (): Response => HttpResponse.json({ message: 'path not found' }, { status: 404 });
    server.use(http.get(`*/${QUEUES}`, missing), http.get(`*/${EXITS}`, missing));
    const { result } = renderHook(() => useSimulatorData(null), {
      client: createQueryClient({ retryDelay: 0 }),
      wrapper: wrapperFor(network('mainnet')),
    });
    await waitFor(() => expect(result.current.input).not.toBeNull());
    expect(result.current).toMatchObject({
      withQueues: false,
      isLoading: false,
      error: null,
      input: { groups: [{ smallCount: 10 }], exitedPerDay: 0 },
    });
  });

  it('reports a failed read while the app keeps retrying it, instead of loading forever', async () => {
    serve({});
    server.use(
      http.get('*/fct_validator_stake_by_entity_daily', () => HttpResponse.json({ message: 'down' }, { status: 500 }))
    );
    const { result } = renderHook(() => useSimulatorData(null), {
      client: createQueryClient({ retryDelay: 60_000 }),
      wrapper: wrapperFor(network('mainnet')),
    });
    await waitFor(() => expect(result.current.error).not.toBeNull());
    expect(result.current.isLoading).toBe(false);
  });

  it('reads nothing on another network', () => {
    const { result } = renderHook(() => useSimulatorData(null), { wrapper: wrapperFor(network('hoodi')) });
    expect(result.current).toMatchObject({ supported: false, isLoading: false, input: null });
  });
});
