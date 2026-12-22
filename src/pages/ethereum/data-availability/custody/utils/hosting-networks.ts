import type { FctCustodyProbeByAsnDaily } from '@/api/types.gen';

/** Probes a day needs before its share is drawn, so one unlucky peer doesn't read as an outage */
const MIN_DAY_PROBES = 100;

/** Column probes, and those the peer answered without the column */
export interface ProbeCounts {
  probes: number;
  missed: number;
}

export interface HostingNetwork extends ProbeCounts {
  /** The organisation, whose autonomous systems count together */
  name: string;
  /** Peers probed on an average day of the window */
  peersPerDay: number;
}

export interface HostingSummary {
  /** UTC days with probes, ascending */
  days: string[];
  hosting: ProbeCounts;
  /** Home, business and unlocated networks */
  other: ProbeCounts;
  /** Hosting networks, the most missed columns first */
  networks: HostingNetwork[];
  /** Share of probes missed on each of `days` (%), for one hosting network or, without a name, all of them */
  missedByDay: (name?: string) => (number | null)[];
}

const add = (counts: ProbeCounts, probes: number, missed: number): void => {
  counts.probes += probes;
  counts.missed += missed;
};

/** Missed columns by the hosting network the probed peer runs on */
export function summariseHosting(rows: FctCustodyProbeByAsnDaily[]): HostingSummary {
  const days = [...new Set(rows.flatMap(row => (row.day_start_date ? [row.day_start_date] : [])))].sort();
  const hosting: ProbeCounts = { probes: 0, missed: 0 };
  const other: ProbeCounts = { probes: 0, missed: 0 };
  const networks = new Map<string, ProbeCounts & { peerDays: number }>();
  const byDay = new Map<string, ProbeCounts>();

  for (const row of rows) {
    const day = row.day_start_date;
    const probes = row.probe_count ?? 0;
    const missed = row.missing_count ?? 0;
    if (!day || probes === 0) continue;
    if (row.network_type !== 'hosting') {
      add(other, probes, missed);
      continue;
    }
    const name = row.autonomous_system_organization || `AS${row.autonomous_system_number}`;
    const network = networks.get(name) ?? { probes: 0, missed: 0, peerDays: 0 };
    networks.set(name, network);
    add(hosting, probes, missed);
    add(network, probes, missed);
    network.peerDays += row.peer_count ?? 0;
    for (const key of [`${day}|`, `${day}|${name}`]) {
      const counts = byDay.get(key) ?? { probes: 0, missed: 0 };
      byDay.set(key, counts);
      add(counts, probes, missed);
    }
  }

  return {
    days,
    hosting,
    other,
    networks: [...networks]
      .map(([name, { probes, missed, peerDays }]) => ({ name, probes, missed, peersPerDay: peerDays / days.length }))
      .sort((a, b) => b.missed - a.missed || b.probes - a.probes),
    missedByDay: (name = '') =>
      days.map(day => {
        const counts = byDay.get(`${day}|${name}`);
        return counts && counts.probes >= MIN_DAY_PROBES ? (counts.missed / counts.probes) * 100 : null;
      }),
  };
}
