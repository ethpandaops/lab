import { describe, expect, it, vi } from 'vitest';
import type { JSX, ReactNode } from 'react';
import { http, HttpResponse } from 'msw';

import { NetworkContext } from '@/contexts/NetworkContext';
import { renderHook, server, waitFor } from '@/test-utils';
import { createQueryClient } from '@/utils/query-client';
import { gloasNetwork } from '@/test-utils/handlers';

import { useExecutionRequests } from './useExecutionRequests';

function wrapper({ children }: { children: ReactNode }): JSX.Element {
  return (
    <NetworkContext
      value={{ currentNetwork: gloasNetwork, networks: [gloasNetwork], isLoading: false, setCurrentNetwork: vi.fn() }}
    >
      {children}
    </NetworkContext>
  );
}

describe('useExecutionRequests', () => {
  it('reads every page of rejected requests across the days, from the first day to the end of the last', async () => {
    const rejectedQueries: URLSearchParams[] = [];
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
      })
    );

    const { result } = renderHook(() => useExecutionRequests(['2026-12-09', '2026-12-10'], 'exit_request'), {
      wrapper,
    });
    await waitFor(() => expect(result.current.isLoading || result.current.isLoadingRejected).toBe(false));

    expect(result.current.error).toBeNull();
    expect(result.current.daily.map(r => r.request_count)).toEqual([172]);
    expect(result.current.rejected.map(r => r.position_in_block)).toEqual([0, 1]);
    expect(rejectedQueries[0]?.get('outcome_epoch_start_date_time_gte')).toBe(String(Date.UTC(2026, 11, 9) / 1000));
    expect(rejectedQueries[0]?.get('outcome_epoch_start_date_time_lt')).toBe(String(Date.UTC(2026, 11, 11) / 1000));
    expect(rejectedQueries[0]?.get('status_eq')).toBe('rejected');
    expect(rejectedQueries[0]?.get('request_type_eq')).toBe('exit_request');
  });

  it('reports a failed read', async () => {
    server.use(
      http.get('*/fct_execution_request_outcome_daily', () => HttpResponse.json({ message: 'down' }, { status: 500 })),
      http.get('*/fct_execution_request_outcome', () => HttpResponse.json({ fct_execution_request_outcome: [] }))
    );

    const { result } = renderHook(() => useExecutionRequests(['2026-12-10'], 'exit_request'), {
      wrapper,
      client: createQueryClient({ retry: false, retryDelay: 0 }),
    });
    await waitFor(() => expect(result.current.error).not.toBeNull());
  });

  it('reads nothing without days', () => {
    const { result } = renderHook(() => useExecutionRequests([], 'exit_request'), { wrapper });
    expect(result.current.isLoading).toBe(false);
    expect(result.current.daily).toEqual([]);
  });
});
