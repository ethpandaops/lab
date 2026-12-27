import { beforeEach, describe, expect, it, vi } from 'vitest';
import { delay, http, HttpResponse, type HttpHandler, type JsonBodyType } from 'msw';
import type { JSX, ReactNode } from 'react';

import { NetworkContext } from '@/contexts/NetworkContext';
import type { Network } from '@/hooks/useConfig/useConfig.types';
import { renderHook, server, waitFor } from '@/test-utils';
import { createQueryClient } from '@/utils/query-client';

import { addDays } from '@/pages/ethereum/pqai/simulator/utils/history';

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
const UPTAKE = 'fct_validator_consolidation_uptake_by_entity_daily';
const MOVEMENT = 'fct_validator_stake_movement_daily';
const CORES = 'fct_validator_top_n_by_attribution_daily';
const FILLED = 'admin_cbt_incremental';
/** Filled from before validators could merge up to `end` */
const filledTo = (end: string): JsonBodyType[] => [
  { position: 1606824000, interval: Date.parse(end) / 1000 - 1606824000 },
];
/** The last one isn't over at NOW */
const RECORDED = ['2026-12-20', '2026-12-21', '2026-12-22'];
const NOW = Date.UTC(2026, 11, 22, 9);
const key = { withdrawal_address: '0x1', organisation: 'a', operator_organisation: 'a', operator: 'a' };

const deposits: Record<string, number> = { '2026-12-21': 5000, '2026-10-01': 4000 };
const exits: Record<string, number> = { '2026-12-01': 600, '2026-01-10': 14_000 };
/** What moved on each day up to the latest full one */
const movement = Array.from({ length: 691 }, (_, i) => addDays('2025-01-30', i)).map(day => ({
  day_start_date: day,
  active_effective_balance: 1e6 * GWEI,
  deposit_amount: (deposits[day] ?? 0) * GWEI,
  exit_effective_balance: (exits[day] ?? 0) * GWEI,
  requested_consolidation_effective_balance: 0,
}));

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
          validator_count: 110,
          effective_balance: 3520 * GWEI,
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
          active_validator_count: 110,
          active_effective_balance: 3520 * GWEI,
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
      () =>
        ['2025-06-01', '2026-11-24', '2026-12-22'].map(day_start_date => ({
          day_start_date,
          organisation: 'a',
          operator_organisation: 'a',
          consolidated_effective_balance: 64 * GWEI,
        })),
      log('consolidations')
    ),
    table(QUEUES, () => [{ ...key, epoch: 5, exit_count: 4, exit_effective_balance: 128 * GWEI }], log(QUEUES)),
    table(
      UPTAKE,
      params =>
        (params.get('day_start_date_in_values') ?? '').split(',').map(day_start_date => ({
          day_start_date,
          organisation: 'a',
          operator_organisation: 'a',
          consolidatable_effective_balance: 5000 * GWEI,
          queued_effective_balance: 0,
          requested_effective_balance_next_28d: 0,
        })),
      log(UPTAKE)
    ),
    table(MOVEMENT, () => movement, log(MOVEMENT)),
    table(FILLED, () => filledTo('2026-12-22T07:00:00Z'), log(FILLED))
  );
}

describe('useSimulatorData', () => {
  beforeEach(() => {
    vi.spyOn(Date, 'now').mockReturnValue(NOW);
  });

  it('reads the latest day with its queues, and what moved before it', async () => {
    const asked: Record<string, URLSearchParams[]> = {};
    serve(asked);
    const { result } = renderHook(() => useSimulatorData(null), { wrapper: wrapperFor(network('mainnet')) });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current).toMatchObject({
      day: '2026-12-21',
      through: '2026-12-21',
      today: { validators: 113, cores: [{ top_n: 7168 }], stake: [{ owner: 'a', validators: 110 }, { validators: 3 }] },
      glamsterdam: { day: '2027-01-26', expected: true },
      withQueues: true,
      supported: true,
      error: null,
      input: {
        groups: [{ organisation: 'a', smallCount: 106, smallEth: 3392 }],
        // The day after the snapshot isn't counted, and only the one within four weeks of it is recent
        stakers: [{ organisation: 'a', smallEth: 3392, recentEth: 64, mergedEth: 128 }],
        deposited: { expected: 100, lastMonth: 5000 / 30 },
        // Halfway between 20 a day over the month and 40 a day over the year
        exited: { expected: 30, lastMonth: 20 },
      },
    });
    // Every two weeks since validators could merge, up to four weeks ago, in two requests
    const cuts = asked[UPTAKE]?.map(params => params.get('day_start_date_in_values')?.split(',') ?? []) ?? [];
    expect(cuts.map(days => days.length)).toEqual([30, 10]);
    expect([cuts[0]?.[0], cuts[1]?.at(-1)]).toEqual(['2025-05-14', '2026-11-11']);
    expect(asked[UPTAKE]?.[0]?.get('consolidatable_effective_balance_gte')).toBe('2000000000000');
    expect(asked[MOVEMENT]?.[0]?.get('day_start_date_ne')).toBe('2026-12-22');
    expect(asked.consolidations?.[0]?.get('day_start_date_ne')).toBe('2026-12-22');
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

  it('goes on without the queues when their table is missing', async () => {
    serve({});
    const missing = (): Response => HttpResponse.json({ message: 'path not found' }, { status: 404 });
    server.use(http.get(`*/${QUEUES}`, missing));
    const { result } = renderHook(() => useSimulatorData(null), {
      client: createQueryClient({ retryDelay: 0 }),
      wrapper: wrapperFor(network('mainnet')),
    });
    await waitFor(() => expect(result.current.input).not.toBeNull());
    expect(result.current).toMatchObject({
      withQueues: false,
      isLoading: false,
      error: null,
      input: { groups: [{ smallCount: 110 }], exited: { expected: 30, lastMonth: 20 } },
    });
  });

  it('says how far what stakers did is recorded, and forecasts nothing without any of it', async () => {
    serve({});
    server.use(table(MOVEMENT, () => movement.slice(0, -3), []));
    const late = renderHook(() => useSimulatorData(null), { wrapper: wrapperFor(network('mainnet')) });
    await waitFor(() => expect(late.result.current.input).not.toBeNull());
    expect(late.result.current).toMatchObject({ day: '2026-12-21', through: '2026-12-18' });

    server.use(table(UPTAKE, () => [], []));
    const empty = renderHook(() => useSimulatorData(null), { wrapper: wrapperFor(network('mainnet')) });
    await waitFor(() => expect(empty.result.current.isLoading).toBe(false));
    expect(empty.result.current).toMatchObject({ day: '2026-12-21', through: null, input: null, error: null });
  });

  it('goes by what stakers merged only as far as it is filled, and by none of it when that is unknown', async () => {
    const asked: URLSearchParams[] = [];
    serve({});
    server.use(table(FILLED, () => filledTo('2026-12-19T12:00:00Z'), asked));
    const late = renderHook(() => useSimulatorData(null), { wrapper: wrapperFor(network('mainnet')) });
    await waitFor(() => expect(late.result.current.input).not.toBeNull());
    expect(late.result.current).toMatchObject({ day: '2026-12-21', through: '2026-12-19', error: null });
    expect(asked[0]?.get('table_eq')).toBe('fct_validator_consolidation_by_entity_daily');
    expect(asked[0]?.get('database_eq')).toBe('mainnet');

    server.use(http.get(`*/${FILLED}`, () => HttpResponse.json({ message: 'unavailable' }, { status: 503 })));
    const unknown = renderHook(() => useSimulatorData(null), { wrapper: wrapperFor(network('mainnet')) });
    await waitFor(() => expect(unknown.result.current.error).not.toBeNull());
    expect(unknown.result.current.input).toBeNull();
  });

  it('loads what stakers merged again when asked to after none of it was filled', async () => {
    serve({});
    server.use(table(FILLED, () => [], []));
    const { result } = renderHook(() => useSimulatorData(null), { wrapper: wrapperFor(network('mainnet')) });
    await waitFor(() => expect(result.current).toMatchObject({ isLoading: false, through: null, input: null }));

    serve({});
    server.use(http.get(`*/${FILLED}`, () => delay(200)));
    result.current.refetch();
    await waitFor(() => expect(result.current.isLoading).toBe(true));
    await delay(100);
    expect(result.current.isLoading).toBe(true);
    await waitFor(() => expect(result.current).toMatchObject({ isLoading: false, through: '2026-12-21' }));
  });

  it('loads again when asked to after nothing of what stakers did was recorded', async () => {
    serve({});
    server.use(table(UPTAKE, () => [], []));
    const { result } = renderHook(() => useSimulatorData(null), { wrapper: wrapperFor(network('mainnet')) });
    await waitFor(() => expect(result.current).toMatchObject({ isLoading: false, through: null }));

    serve({});
    server.use(http.get(`*/${UPTAKE}`, () => delay(200)));
    result.current.refetch();
    await waitFor(() => expect(result.current.isLoading).toBe(true));
    await waitFor(() => expect(result.current).toMatchObject({ isLoading: false, through: '2026-12-21' }));
  });

  it.each(['fct_validator_stake_by_entity_daily', UPTAKE, MOVEMENT])(
    'reports a failed read of %s while the app keeps retrying it, instead of loading forever',
    async name => {
      serve({});
      server.use(http.get(`*/${name}`, () => HttpResponse.json({ message: 'down' }, { status: 500 })));
      const { result } = renderHook(() => useSimulatorData(null), {
        client: createQueryClient({ retryDelay: 60_000 }),
        wrapper: wrapperFor(network('mainnet')),
      });
      await waitFor(() => expect(result.current.error).not.toBeNull());
      expect(result.current.isLoading).toBe(false);
    }
  );

  it('reads nothing on another network', () => {
    const { result } = renderHook(() => useSimulatorData(null), { wrapper: wrapperFor(network('hoodi')) });
    expect(result.current).toMatchObject({ supported: false, isLoading: false, input: null });
  });
});
