import { describe, expect, it } from 'vitest';
import { summariseHosting } from './hosting-networks';

describe('summariseHosting', () => {
  const row = (
    day: string,
    asn: number,
    name: string,
    type: string,
    peers: number,
    probes: number,
    missing: number,
    failed = 0
  ): Parameters<typeof summariseHosting>[0][number] => ({
    day_start_date: day,
    autonomous_system_number: asn,
    autonomous_system_organization: name,
    network_type: type,
    peer_count: peers,
    probe_count: probes,
    missing_count: missing,
    failure_count: failed,
  });
  const summary = summariseHosting([
    row('2026-09-02', 1, 'Acme', 'hosting', 10, 900, 90),
    row('2026-09-02', 2, 'Acme', 'hosting', 2, 100, 60),
    row('2026-09-01', 1, 'Acme', 'hosting', 8, 1000, 0),
    // Timed out without an answer, which is not a missed column
    row('2026-09-02', 3, 'Birch', 'hosting', 3, 400, 4, 300),
    row('2026-09-01', 3, 'Birch', 'hosting', 1, 20, 20),
    row('2026-09-02', 4, 'Homenet', 'other', 5, 500, 100),
    row('2026-09-02', 0, 'unknown', 'unknown', 1, 100, 20),
  ]);

  it('counts an organisation once across its autonomous systems, the most missed first', () => {
    expect(summary.networks).toEqual([
      { name: 'Acme', probes: 2000, missed: 150, peersPerDay: 10 },
      { name: 'Birch', probes: 420, missed: 24, peersPerDay: 2 },
    ]);
  });

  it('puts every probe in hosting or in the other networks', () => {
    expect(summary.hosting).toEqual({ probes: 2420, missed: 174 });
    expect(summary.other).toEqual({ probes: 600, missed: 120 });
  });

  it('weights each day by probes and leaves out days with too few', () => {
    expect(summary.days).toEqual(['2026-09-01', '2026-09-02']);
    expect(summary.missedByDay('Acme')).toEqual([0, 15]);
    expect(summary.missedByDay('Birch')).toEqual([null, 1]);
    expect(summary.missedByDay()[1]).toBeCloseTo((154 / 1400) * 100);
  });
});
