import { describe, expect, it, vi } from 'vitest';
import { http, HttpResponse } from 'msw';
import type { JSX, ReactNode } from 'react';

import { NetworkContext } from '@/contexts/NetworkContext';
import type { Network } from '@/hooks/useConfig/useConfig.types';
import { renderHook, server, waitFor } from '@/test-utils';

import { useFailureDays } from './useFailureDays';

const network: Network = {
  name: 'sepolia',
  display_name: 'Sepolia',
  chain_id: 11155111,
  genesis_time: 1655733600,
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

const serveFailures = (): { params: () => URLSearchParams | null } => {
  let params: URLSearchParams | null = null;
  server.use(
    http.get('*/fct_transaction_failure_daily', ({ request }) => {
      params = new URL(request.url).searchParams;
      return HttpResponse.json({ fct_transaction_failure_daily: [{ day_start_date: '2026-09-24' }] });
    })
  );
  return { params: () => params };
};

describe('useFailureDays', () => {
  it('reads every day before today for the whole history, leaving out the unfinished day', async () => {
    const request = serveFailures();
    const { result } = renderHook(() => useFailureDays('all', '2026-09-26'), { wrapper });
    await waitFor(() => expect(result.current.rows).toHaveLength(1));

    expect(request.params()?.get('day_start_date_ne')).toBe('2026-09-26');
    expect(request.params()?.get('day_start_date_in_values')).toBeNull();
  });

  it('reads the days of a span', async () => {
    const request = serveFailures();
    const { result } = renderHook(() => useFailureDays({ from: '2026-09-24', to: '2026-09-25' }, '2026-09-26'), {
      wrapper,
    });
    await waitFor(() => expect(result.current.rows).toHaveLength(1));

    expect(request.params()?.get('day_start_date_in_values')).toBe('2026-09-24,2026-09-25');
  });
});
