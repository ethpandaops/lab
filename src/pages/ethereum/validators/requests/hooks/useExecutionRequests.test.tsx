import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { JSX, ReactNode } from 'react';
import { http, HttpResponse } from 'msw';

import { NetworkContext } from '@/contexts/NetworkContext';
import { act, renderHook, server, waitFor } from '@/test-utils';
import { createQueryClient } from '@/utils/query-client';
import { gloasNetwork } from '@/test-utils/handlers';

import { useExecutionRequests } from './useExecutionRequests';

let currentNetwork = gloasNetwork;
beforeEach(() => {
  currentNetwork = gloasNetwork;
});

function wrapper({ children }: { children: ReactNode }): JSX.Element {
  return (
    <NetworkContext
      value={{ currentNetwork, networks: [currentNetwork], isLoading: false, setCurrentNetwork: vi.fn() }}
    >
      {children}
    </NetworkContext>
  );
}

const DEC_9 = Date.UTC(2026, 11, 9) / 1000;

const noRejected = [
  http.get('*/fct_execution_request_outcome', () => HttpResponse.json({ fct_execution_request_outcome: [] })),
  http.get('*/fct_execution_request_rejected_transaction', () =>
    HttpResponse.json({ fct_execution_request_rejected_transaction: [] })
  ),
];

describe('useExecutionRequests', () => {
  it('reads every page of rejected requests across the days, from the first day to the end of the last', async () => {
    const rejectedQueries: URLSearchParams[] = [];
    let transactionQuery: URLSearchParams | undefined;
    server.use(
      http.get('*/fct_execution_request_outcome_daily', () =>
        HttpResponse.json({
          fct_execution_request_outcome_daily: [
            { day_start_date: '2026-12-10', request_type: 'exit_request', status: 'applied', request_count: 172 },
          ],
        })
      ),
      http.get('*/fct_execution_request_outcome', ({ request }) => {
        const query = new URL(request.url).searchParams;
        rejectedQueries.push(query);
        return HttpResponse.json(
          query.get('page_token')
            ? { fct_execution_request_outcome: [{ position_in_block: 1, status: 'rejected' }] }
            : { fct_execution_request_outcome: [{ position_in_block: 0, status: 'rejected' }], next_page_token: 'p2' }
        );
      }),
      http.get('*/fct_execution_request_rejected_transaction', ({ request }) => {
        transactionQuery = new URL(request.url).searchParams;
        return HttpResponse.json({
          fct_execution_request_rejected_transaction: [{ position_in_block: 1, from_address: '0xaa' }],
        });
      })
    );

    const { result } = renderHook(() => useExecutionRequests('day', [DEC_9, DEC_9 + 86_400]), {
      wrapper,
    });
    await waitFor(() => expect(result.current.isLoading || result.current.isLoadingRejected).toBe(false));

    expect(result.current.error).toBeNull();
    expect(result.current.counts.map(r => [r.start, r.request_count])).toEqual([[DEC_9 + 86_400, 172]]);
    expect(result.current.rejected.map(r => r.position_in_block)).toEqual([0, 1]);
    expect(rejectedQueries[0]?.get('outcome_epoch_start_date_time_gte')).toBe(String(DEC_9));
    expect(rejectedQueries[0]?.get('outcome_epoch_start_date_time_lt')).toBe(String(DEC_9 + 2 * 86_400));
    expect(rejectedQueries[0]?.get('status_eq')).toBe('rejected');
    expect(result.current.transactions.map(t => t.from_address)).toEqual(['0xaa']);
    // A request decided at the start of the first day can be from two epochs before it
    expect(transactionQuery?.get('slot_start_date_time_gte')).toBe(String(DEC_9 - 768));
    expect(transactionQuery?.get('slot_start_date_time_lt')).toBe(String(DEC_9 + 2 * 86_400));
  });

  it('reads the hourly counts from the first hour for a range of hours', async () => {
    let query: URLSearchParams | undefined;
    server.use(
      http.get('*/fct_execution_request_outcome_hourly', ({ request }) => {
        query = new URL(request.url).searchParams;
        return HttpResponse.json({
          fct_execution_request_outcome_hourly: [
            { hour_start_date_time: DEC_9, request_type: 'deposit', status: 'applied', request_count: 3 },
          ],
        });
      }),
      ...noRejected
    );

    const { result } = renderHook(() => useExecutionRequests('hour', [DEC_9, DEC_9 + 3600]), { wrapper });
    await waitFor(() => expect(result.current.counts).toHaveLength(1));

    expect(result.current.counts[0]?.start).toBe(DEC_9);
    expect(query?.get('hour_start_date_time_gte')).toBe(String(DEC_9));
  });

  it('reports a failed read', async () => {
    server.use(
      http.get('*/fct_execution_request_outcome_daily', () => HttpResponse.json({ message: 'down' }, { status: 500 })),
      ...noRejected
    );

    const { result } = renderHook(() => useExecutionRequests('day', [DEC_9]), {
      wrapper,
      client: createQueryClient({ retry: false, retryDelay: 0 }),
    });
    await waitFor(() => expect(result.current.error).not.toBeNull());
  });

  it('keeps the rejected requests when their transactions fail to load, and while they load again', async () => {
    const client = createQueryClient({ retry: false, retryDelay: 0 });
    server.use(
      http.get('*/fct_execution_request_outcome_daily', () =>
        HttpResponse.json({ fct_execution_request_outcome_daily: [] })
      ),
      http.get('*/fct_execution_request_outcome', () =>
        HttpResponse.json({ fct_execution_request_outcome: [{ source_address: '0xcc', status: 'rejected' }] })
      ),
      http.get('*/fct_execution_request_rejected_transaction', () =>
        HttpResponse.json({ message: 'not found' }, { status: 404 })
      )
    );

    const states: boolean[] = [];
    const { result } = renderHook(
      () => {
        const requests = useExecutionRequests('day', [DEC_9]);
        states.push(requests.isLoadingRejected);
        return requests;
      },
      { wrapper, client }
    );
    await waitFor(() => expect(result.current.isLoadingRejected).toBe(false));

    expect(result.current.rejected.map(r => r.source_address)).toEqual(['0xcc']);
    expect(result.current.transactions).toEqual([]);
    expect(result.current.rejectedError).toBeNull();

    states.length = 0;
    await act(() => client.refetchQueries({ queryKey: ['execution-requests', 'rejected-transactions'] }));
    expect(states).not.toContain(true);
    expect(states.length).toBeGreaterThan(0);
  });

  it('keeps the rejected requests while the same range moves on, and not for another range or network', async () => {
    let calls = 0;
    const slow = new Promise<never>(() => {});
    server.use(
      http.get('*/fct_execution_request_outcome_hourly', () =>
        HttpResponse.json({ fct_execution_request_outcome_hourly: [] })
      ),
      http.get('*/fct_execution_request_outcome', () =>
        calls++ ? slow : HttpResponse.json({ fct_execution_request_outcome: [{ source_address: '0xcc' }] })
      ),
      http.get('*/fct_execution_request_rejected_transaction', () =>
        HttpResponse.json({ fct_execution_request_rejected_transaction: [] })
      )
    );
    const { result, rerender } = renderHook(({ starts }) => useExecutionRequests('hour', starts), {
      wrapper,
      initialProps: { starts: [DEC_9, DEC_9 + 3600] },
    });
    await waitFor(() => expect(result.current.isLoadingRejected).toBe(false));

    rerender({ starts: [DEC_9 + 3600, DEC_9 + 7200] });
    expect(result.current.rejected.map(r => r.source_address)).toEqual(['0xcc']);
    expect(result.current.isLoadingRejected).toBe(false);

    rerender({ starts: [DEC_9 + 3600, DEC_9 + 7200, DEC_9 + 10_800, DEC_9 + 14_400].slice(1) });
    expect(result.current.rejected).toEqual([]);
    expect(result.current.isLoadingRejected).toBe(true);

    rerender({ starts: [DEC_9, DEC_9 + 3600] });
    expect(result.current.rejected.map(r => r.source_address)).toEqual(['0xcc']);
    currentNetwork = { ...gloasNetwork, name: 'other' };
    rerender({ starts: [DEC_9, DEC_9 + 3600] });
    expect(result.current.rejected).toEqual([]);
  });

  it('reads nothing without days', () => {
    const { result } = renderHook(() => useExecutionRequests('day', []), { wrapper });
    expect(result.current.isLoading).toBe(false);
    expect(result.current.counts).toEqual([]);
  });
});
