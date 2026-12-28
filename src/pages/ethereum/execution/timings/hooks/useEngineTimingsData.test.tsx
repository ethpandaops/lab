import { beforeEach, describe, expect, it, vi } from 'vitest';
import { http, HttpResponse } from 'msw';
import { type JSX, type ReactNode } from 'react';

import { NetworkContext } from '@/contexts/NetworkContext';
import { renderHook, server, waitFor } from '@/test-utils';
import { NOW_MS } from '@/test-utils/time';
import type { TimeRange } from '@/pages/ethereum/execution/timings/IndexPage.types';
import { useEngineTimingsData } from './useEngineTimingsData';

/** The tables a range is read from, on a network whose genesis was `age` seconds ago */
async function tablesRead(timeRange: TimeRange, age: number): Promise<{ isDaily: boolean; tables: string[] }> {
  const tables = new Set<string>();
  server.use(
    http.get('/api/v1/:table', ({ params }) => {
      tables.add(String(params.table));
      return HttpResponse.json({});
    })
  );
  const network = {
    name: 'devnet-1',
    display_name: 'Devnet 1',
    chain_id: 1,
    genesis_time: NOW_MS / 1000 - age,
    genesis_delay: 0,
    forks: { consensus: {} },
  };
  const wrapper = ({ children }: { children: ReactNode }): JSX.Element => (
    <NetworkContext
      value={{ currentNetwork: network, setCurrentNetwork: vi.fn(), networks: [network], isLoading: false }}
    >
      {children}
    </NetworkContext>
  );
  const { result } = renderHook(
    () => useEngineTimingsData({ timeRange, referenceNodesOnly: false, activeTab: 'getBlobs' }),
    { wrapper }
  );
  await waitFor(() => expect(result.current.data).not.toBeNull());
  await waitFor(() => expect(result.current.isLoadingBlobs).toBe(false));
  return { isDaily: result.current.isDaily, tables: [...tables] };
}

// NOW_MS is 2026-09-26 12:00 UTC
const HOUR = 3600;

describe('useEngineTimingsData', () => {
  beforeEach(() => {
    vi.spyOn(Date, 'now').mockReturnValue(NOW_MS);
  });

  it('reads no daily table at any range until the network has a complete UTC day', async () => {
    for (const range of ['7days', '31days', '90days', 'all'] as const) {
      const { isDaily, tables } = await tablesRead(range, 30 * HOUR);
      expect(isDaily).toBe(false);
      expect(tables).toContain('fct_engine_new_payload_by_el_client_hourly');
      expect(tables).toContain('fct_engine_get_blobs_duration_chunked_50ms_hourly');
      expect(tables.filter(table => table.endsWith('_daily'))).toEqual([]);
    }
  });

  it('reads the daily tables for All from the first complete UTC day on', async () => {
    const { isDaily, tables } = await tablesRead('all', 36 * HOUR);
    expect(isDaily).toBe(true);
    expect(tables).toContain('fct_engine_new_payload_by_el_client_daily');
    expect(tables.filter(table => table.endsWith('_hourly'))).toEqual([]);
  });
});
