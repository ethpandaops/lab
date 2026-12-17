import { describe, expect, it, vi } from 'vitest';
import { http, HttpResponse } from 'msw';
import type { JSX, ReactNode } from 'react';

import { NetworkContext } from '@/contexts/NetworkContext';
import { renderHook, server, waitFor } from '@/test-utils';
import { gloasNetwork } from '@/test-utils/handlers';

import { useEntityPerformance } from './useEntityPerformance';

function wrapper({ children }: { children: ReactNode }): JSX.Element {
  return (
    <NetworkContext
      value={{ currentNetwork: gloasNetwork, networks: [gloasNetwork], isLoading: false, setCurrentNetwork: vi.fn() }}
    >
      {children}
    </NetworkContext>
  );
}

const row = (entity: string, totalDuties: number, attested: number): Record<string, unknown> => ({
  entity,
  period: '30d',
  period_start_date_time: 1_795_000_000,
  period_end_date_time: 1_797_500_000,
  total_duties: totalDuties,
  attested_count: attested,
  missed_count: totalDuties - attested,
  head_correct_count: attested,
  target_correct_count: attested,
  source_correct_count: attested,
  block_count: 0,
  mev_block_count: 0,
  orphaned_block_count: 0,
  missed_slot_count: 0,
});

describe('useEntityPerformance', () => {
  it("sums an entity's rows, one per operator organisation, instead of keeping the last", async () => {
    server.use(
      http.get('*/fct_validator_performance_by_entity_rolling', () =>
        HttpResponse.json({
          fct_validator_performance_by_entity_rolling: [
            row('lido', 97_000_000, 96_900_000),
            row('lido', 1_000_000, 990_000),
            row('binance', 246_000_000, 245_000_000),
          ],
        })
      )
    );

    const { result } = renderHook(() => useEntityPerformance('30d'), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.entities.get('lido')?.duties).toBe(98_000_000);
    expect(result.current.entities.get('binance')?.duties).toBe(246_000_000);
    expect(result.current.network.duties).toBe(344_000_000);
  });
});
