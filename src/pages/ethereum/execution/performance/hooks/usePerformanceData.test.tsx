import { describe, expect, it, vi } from 'vitest';
import { http, HttpResponse } from 'msw';
import type { JSX, ReactNode } from 'react';

import { NetworkContext } from '@/contexts/NetworkContext';
import type { Network } from '@/hooks/useConfig/useConfig.types';
import { act, renderHook, server, waitFor } from '@/test-utils';
import { NOW_MS } from '@/test-utils/time';
import { createQueryClient } from '@/utils/query-client';

import { usePerformanceData } from './usePerformanceData';

const network: Network = {
  name: 'hoodi',
  display_name: 'Hoodi',
  chain_id: 560048,
  genesis_time: 1742213400,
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

const end = NOW_MS / 1000;

/** Every table answers with one row, except the ones in `failing`, which answer 500 without a body */
const serve = (failing: string[]): void =>
  server.use(
    http.get('*/api/v1/:table', ({ params }) => {
      const table = String(params.table);
      return failing.includes(table)
        ? new HttpResponse(null, { status: 500 })
        : HttpResponse.json({ [table]: [{ block_count: 1 }] });
    })
  );

describe('usePerformanceData', () => {
  it.each([
    [{ grain: 'hour', length: 24 } as const, 'fct_engine_new_payload_gas_bucket_window'],
    [null, 'fct_engine_new_payload_by_slot'],
  ])('reports block data that fails with window %j, and reads it again on retry', async (window, table) => {
    serve([table]);
    const { result } = renderHook(
      () => usePerformanceData({ start: end - 86_400, end, daily: false, window, referenceNodesOnly: false }),
      // The app's client: a failed query waits to retry instead of settling on an error
      { wrapper, client: createQueryClient({ retryDelay: 60_000 }) }
    );
    await waitFor(() => expect(result.current.failures.blocks).toBeTruthy());
    await waitFor(() => expect(result.current.hourly).not.toBeNull());
    expect(result.current.failures.timings).toBeNull();
    expect(result.current.rollup).toBeNull();

    serve([]);
    act(() => result.current.retry());
    await waitFor(() => expect(result.current.rollup).not.toBeNull());
    expect(result.current.failures.blocks).toBeNull();
  });
});
