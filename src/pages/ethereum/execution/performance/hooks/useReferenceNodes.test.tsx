import { describe, expect, it, vi } from 'vitest';
import { http, HttpResponse } from 'msw';
import type { JSX, ReactNode } from 'react';

import { NetworkContext } from '@/contexts/NetworkContext';
import type { Network } from '@/hooks/useConfig/useConfig.types';
import { renderHook, server, waitFor } from '@/test-utils';

import { useReferenceNodes } from './useReferenceNodes';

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

/** Daily timings per node class, filtered as the API does */
const serveTimings = (nodeClasses: string[]): void =>
  server.use(
    http.get('*/fct_engine_new_payload_by_el_client_daily', ({ request }) => {
      const nodeClass = new URL(request.url).searchParams.get('node_class_eq');
      return HttpResponse.json({
        fct_engine_new_payload_by_el_client_daily: nodeClasses
          .filter(value => nodeClass === null || value === nodeClass)
          .map(value => ({ day_start_date: '2026-09-25', node_class: value })),
      });
    })
  );

describe('useReferenceNodes', () => {
  it.each([
    [['', 'eip7870-block-builder'], true],
    [[''], false],
  ])('tells from the timings of node classes %j that a network has them: %s', async (nodeClasses, expected) => {
    serveTimings(nodeClasses);
    const { result } = renderHook(() => useReferenceNodes(), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.hasReferenceNodes).toBe(expected);
  });
});
