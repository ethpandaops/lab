import { describe, it, expect, vi } from 'vitest';
import { http, HttpResponse } from 'msw';
import type { FctEngineNewPayloadByElClientDaily } from '@/api/types.gen';
import { fireEvent, render, screen, server } from '@/test-utils';
import { ClientVersionBreakdown } from './ClientVersionBreakdown';

const OLD = '26.11-develop-25390b5';
const NEW = '26.11-develop-9c39ff7';

const OBSERVATIONS = [
  {
    meta_client_name: 'ethpandaops/mainnet/utility-mainnet-prysm-besu-tysm-7870-001',
    meta_execution_version: OLD,
    status: 'VALID',
    duration_ms: 38,
  },
  {
    meta_client_name: 'ethpandaops/mainnet/sigma-mainnet-prysm-besu-tysm-7870-001',
    meta_execution_version: NEW,
    status: 'VALID',
    duration_ms: 60,
  },
];

describe('ClientVersionBreakdown', () => {
  it('lists only the nodes that ran a version when that version is expanded', async () => {
    server.use(
      http.get('*', ({ request }) => {
        const version = new URL(request.url).searchParams.get('meta_execution_version_eq');
        return HttpResponse.json({
          int_engine_new_payload: OBSERVATIONS.filter(o => !version || o.meta_execution_version === version),
        });
      })
    );

    render(
      <ClientVersionBreakdown
        data={OBSERVATIONS.map(o => ({
          meta_execution_implementation: 'Besu',
          meta_execution_version: o.meta_execution_version,
          observation_count: 1,
          avg_duration_ms: o.duration_ms,
          min_duration_ms: o.duration_ms,
          max_duration_ms: o.duration_ms,
          status: o.status,
        }))}
        noCard
        hideObservations
        hideRange
        expandable
        slot={15743593}
        durationStatusFilter="VALID"
      />
    );

    fireEvent.click(screen.getByText('2 versions'));
    fireEvent.click(screen.getByText(NEW));

    expect(await screen.findByText('sigma/prysm-besu-tysm-7870-001')).toBeInTheDocument();
    expect(screen.queryByText('utility/prysm-besu-tysm-7870-001')).not.toBeInTheDocument();
  });

  it('counts a version seen yesterday as current in daily rows', () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-08T03:46:00Z') });
    const day = (implementation: string, date: string): FctEngineNewPayloadByElClientDaily => ({
      meta_execution_implementation: implementation,
      meta_execution_version: '1.0.0',
      day_start_date: date,
      observation_count: 10,
      avg_duration_ms: 30,
    });

    try {
      render(
        <ClientVersionBreakdown
          data={[]}
          hourlyData={[
            day('Besu', '2026-12-01'),
            day('Besu', '2026-12-07'),
            day('Nethermind', '2026-12-03'),
            day('Nethermind', '2026-12-05'),
          ]}
          noCard
          hideRange
        />
      );

      expect(screen.getByText('7d ago – now')).toBeInTheDocument();
      expect(screen.getByText('5d – 2d ago')).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });
});
