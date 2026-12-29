import { beforeEach, describe, expect, it, vi } from 'vitest';
import { http, HttpResponse } from 'msw';
import { type JSX, type ReactNode } from 'react';

import { NetworkContext } from '@/contexts/NetworkContext';
import type { Network } from '@/hooks/useConfig/useConfig.types';
import { renderHook, server, waitFor } from '@/test-utils';
import { NOW_MS } from '@/test-utils/time';
import { useGlamsterdam } from './useGlamsterdam';

// NOW_MS is 2026-09-26 12:00 UTC
const forkAt = (iso: string): Network['forks'] => ({
  consensus: { gloas: { epoch: 1, timestamp: Date.parse(iso) / 1000 } },
});
const sepolia: Network = {
  name: 'sepolia',
  display_name: 'Sepolia',
  chain_id: 11155111,
  genesis_time: 1655733600,
  genesis_delay: 0,
  forks: forkAt('2026-09-16T13:53:36Z'),
};
const mainnet: Network = { ...sepolia, name: 'mainnet', display_name: 'Mainnet', forks: { consensus: {} } };

const wrapper = (network: Network) =>
  function Wrapper({ children }: { children: ReactNode }): JSX.Element {
    return (
      <NetworkContext
        value={{ currentNetwork: network, setCurrentNetwork: vi.fn(), networks: [network], isLoading: false }}
      >
        {children}
      </NetworkContext>
    );
  };

const serveBounds = (tables: string[]): void => {
  server.use(
    http.get('/api/v1/:network/bounds', () =>
      HttpResponse.json(Object.fromEntries(tables.map(t => [t, { min: 1, max: 2 }])))
    )
  );
};

const tables = (day: string[]): { day: string[]; hour: string[] } => ({
  day,
  hour: ['fct_builder_performance_hourly'],
});

describe('useGlamsterdam', () => {
  beforeEach(() => {
    vi.spyOn(Date, 'now').mockReturnValue(NOW_MS);
  });

  it('is pending until every table the page reads has rows', async () => {
    serveBounds(['fct_builder_performance_daily']);
    const { result } = renderHook(
      () => useGlamsterdam(tables(['fct_builder_performance_daily', 'fct_builder_registry_daily']), '30d'),
      { wrapper: wrapper(sepolia) }
    );
    expect(result.current.status).toBe('loading');
    await waitFor(() => expect(result.current.status).toBe('pending'));
    expect(result.current.activation?.day).toBe('2026-09-16');
  });

  it('is ready once they all have rows', async () => {
    serveBounds(['fct_builder_performance_daily', 'fct_builder_registry_daily']);
    const { result } = renderHook(
      () => useGlamsterdam(tables(['fct_builder_performance_daily', 'fct_builder_registry_daily']), '30d'),
      { wrapper: wrapper(sepolia) }
    );
    await waitFor(() => expect(result.current.status).toBe('ready'));
  });

  it('is unscheduled on a network whose config has no Gloas fork, whatever its tables hold', async () => {
    serveBounds(['fct_builder_performance_daily']);
    const { result } = renderHook(() => useGlamsterdam(tables(['fct_builder_performance_daily']), '30d'), {
      wrapper: wrapper(mainnet),
    });
    await waitFor(() => expect(result.current.status).toBe('unscheduled'));
    expect(result.current.activation).toBeNull();
  });

  it("is scheduled until the fork's hour has ended, whatever its tables hold", async () => {
    serveBounds(['fct_builder_performance_daily']);
    for (const iso of ['2026-09-30T19:12:24Z', '2026-09-26T12:00:00Z']) {
      const { result } = renderHook(() => useGlamsterdam(tables(['fct_builder_performance_daily']), '30d'), {
        wrapper: wrapper({ ...sepolia, forks: forkAt(iso) }),
      });
      await waitFor(() => expect(result.current.status).toBe('scheduled'));
    }
  });

  it('is ready once the day after the fork has ended', async () => {
    serveBounds(['fct_builder_performance_daily']);
    const { result } = renderHook(() => useGlamsterdam(tables(['fct_builder_performance_daily']), '30d'), {
      wrapper: wrapper({ ...sepolia, forks: forkAt('2026-09-24T19:12:24Z') }),
    });
    await waitFor(() => expect(result.current.status).toBe('ready'));
  });

  it('charts hours on every window right after the fork, from its hour, before any day after it is over', async () => {
    serveBounds(['fct_builder_performance_daily', 'fct_builder_performance_hourly']);
    const { result } = renderHook(() => useGlamsterdam(tables(['fct_builder_performance_daily']), '30d'), {
      wrapper: wrapper({ ...sepolia, forks: forkAt('2026-09-25T19:12:24Z') }),
    });
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.grain).toBe('hour');
    expect(result.current.span).toEqual({ from: '2026-09-25T19:00', to: '2026-09-26T11:00' });
  });

  it("is pending, not scheduled, once the fork's hour has ended but the hourly tables have no rows", async () => {
    serveBounds(['fct_builder_performance_daily']);
    const { result } = renderHook(() => useGlamsterdam(tables(['fct_builder_performance_daily']), '30d'), {
      wrapper: wrapper({ ...sepolia, forks: forkAt('2026-09-25T19:12:24Z') }),
    });
    await waitFor(() => expect(result.current.status).toBe('pending'));
    expect(result.current.span).toBeNull();
  });

  it('charts the last 168 hours on the 7-day window and days on longer ones once the fork is over a week old', async () => {
    serveBounds(['fct_builder_performance_daily', 'fct_builder_performance_hourly']);
    const render = (window: '7d' | '30d'): { current: ReturnType<typeof useGlamsterdam> } =>
      renderHook(() => useGlamsterdam(tables(['fct_builder_performance_daily']), window), {
        wrapper: wrapper(sepolia),
      }).result;
    const month = render('30d');
    await waitFor(() => expect(month.current.status).toBe('ready'));
    expect(month.current).toMatchObject({ grain: 'day', span: { from: '2026-09-17', to: '2026-09-25' } });
    const week = render('7d');
    await waitFor(() => expect(week.current.status).toBe('ready'));
    expect(week.current).toMatchObject({ grain: 'hour', span: { from: '2026-09-19T12:00', to: '2026-09-26T11:00' } });
  });

  it('keeps longer windows on hours until they hold more than a week of complete days after the fork', async () => {
    serveBounds(['fct_builder_performance_daily', 'fct_builder_performance_hourly']);
    const render = (iso: string): { current: ReturnType<typeof useGlamsterdam> } =>
      renderHook(() => useGlamsterdam(tables(['fct_builder_performance_daily']), '30d'), {
        wrapper: wrapper({ ...sepolia, forks: forkAt(iso) }),
      }).result;
    const sevenDays = render('2026-09-18T10:00:00Z');
    await waitFor(() => expect(sevenDays.current.status).toBe('ready'));
    expect(sevenDays.current).toMatchObject({
      grain: 'hour',
      span: { from: '2026-09-19T12:00', to: '2026-09-26T11:00' },
    });
    const eightDays = render('2026-09-17T23:00:00Z');
    await waitFor(() => expect(eightDays.current.status).toBe('ready'));
    expect(eightDays.current).toMatchObject({ grain: 'day', span: { from: '2026-09-18', to: '2026-09-25' } });
  });

  it("is scheduled by the hour until the fork's hour has ended", async () => {
    serveBounds(['fct_builder_performance_daily', 'fct_builder_performance_hourly']);
    const { result } = renderHook(() => useGlamsterdam(tables(['fct_builder_performance_daily']), '7d'), {
      wrapper: wrapper({ ...sepolia, forks: forkAt('2026-09-26T12:00:00Z') }),
    });
    await waitFor(() => expect(result.current.status).toBe('scheduled'));
    expect(result.current.grain).toBe('hour');
    expect(result.current.span).toBeNull();
  });
});
