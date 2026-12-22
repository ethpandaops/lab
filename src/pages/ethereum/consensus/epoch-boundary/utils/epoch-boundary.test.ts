import { describe, expect, it } from 'vitest';
import type {
  FctBlockFirstSeenAtEpochStart,
  FctBlockFirstSeenBySlotInEpochDaily,
  FctBlockFirstSeenHistogramBySlotInEpochDaily,
  FctBlockPayloadFirstSeenHistogramByBuilderDaily,
  FctBlockImportBySlotInEpochDaily,
  FctSlotPayloadOutcome,
  FctSlotPayloadOutcomeByClientDaily,
  FctSlotPayloadOutcomeByClientEntityDaily,
  FctSlotPayloadOutcomeByEntityDaily,
  FctSlotPayloadOutcomeBySlotInEpochDaily,
} from '@/api/types.gen';
import {
  arrivalBandWithout,
  arrivalCounts,
  arrivedBy,
  clientOutcomes,
  dailyPoints,
  failures,
  firstSeenSummary,
  formatRatio,
  importByClient,
  onSide,
  operatorOutcomes,
  slot0FailuresBySource,
  splitForkDay,
  sumByPosition,
  sumGroup,
  timingStages,
  topOperatorByClient,
  topOrphanOperator,
  type TimingStage,
} from './epoch-boundary';

function position(
  day: string,
  slot: number,
  counts: { slots: number; orphaned?: number; missed?: number; empty?: number }
): FctSlotPayloadOutcomeBySlotInEpochDaily {
  const orphaned = counts.orphaned ?? 0;
  const missed = counts.missed ?? 0;
  const empty = counts.empty ?? 0;
  const blocks = counts.slots - orphaned - missed;
  return {
    day_start_date: day,
    slot_in_epoch: slot,
    slot_count: counts.slots,
    block_count: blocks,
    orphaned_block_count: orphaned,
    missed_slot_count: missed,
    full_payload_count: blocks - empty,
    empty_payload_count: empty,
    unknown_payload_count: 0,
  };
}

describe('outcome sums', () => {
  const rows = [
    position('2026-12-14', 0, { slots: 225, orphaned: 3, missed: 10 }),
    position('2026-12-14', 1, { slots: 225, orphaned: 9 }),
    position('2026-12-14', 2, { slots: 225, orphaned: 1 }),
    position('2026-12-14', 31, { slots: 225, missed: 4 }),
    position('2026-12-15', 0, { slots: 225, orphaned: 5, empty: 7 }),
    position('2026-12-15', 17, { slots: 225, empty: 2 }),
  ];

  it('keeps slot 1 out of both slot 0 and the slots 2–31 baseline', () => {
    const rest = sumGroup(rows, '2-31');
    expect(rest.slots).toBe(675);
    expect(failures(rest)).toBe(3);
    expect(sumGroup(rows, '0').orphaned).toBe(8);
  });

  it('counts an empty payload and an orphan as failures, but not a missed slot', () => {
    expect(failures(sumGroup(rows, '0'))).toBe(15);
    expect(sumGroup(rows, '0').missed).toBe(10);
  });

  it('sums each position across days', () => {
    const positions = sumByPosition(rows);
    expect(positions).toHaveLength(32);
    expect(positions[0]?.slots).toBe(450);
    expect(positions[1]?.orphaned).toBe(9);
    expect(positions[30]?.slots).toBe(0);
  });

  it('builds one point a day from slot 0 and slots 2–31 only', () => {
    const points = dailyPoints(rows);
    expect(points.map(p => p.day)).toEqual(['2026-12-14', '2026-12-15']);
    expect(points[0]?.rest.slots).toBe(450);
    expect(points[1]?.slot0.empty).toBe(7);
  });
});

function entity(
  day: string,
  group: string,
  operator: string,
  counts: { slots: number; orphaned?: number; empty?: number },
  organisation = operator
): FctSlotPayloadOutcomeByEntityDaily {
  const orphaned = counts.orphaned ?? 0;
  const empty = counts.empty ?? 0;
  return {
    day_start_date: day,
    slot_in_epoch_group: group,
    organisation,
    operator_organisation: operator,
    slot_count: counts.slots,
    block_count: counts.slots - orphaned,
    orphaned_block_count: orphaned,
    missed_slot_count: 0,
    full_payload_count: counts.slots - orphaned - empty,
    empty_payload_count: empty,
    unknown_payload_count: 0,
  };
}

describe('operators', () => {
  const rows = [
    entity('2026-12-14', '0', 'upbit', { slots: 4, orphaned: 3 }),
    entity('2026-12-15', '0', 'upbit', { slots: 3, orphaned: 2 }),
    entity('2026-12-14', '2-31', 'upbit', { slots: 120 }),
    entity('2026-12-14', '0', 'coinbase', { slots: 30, orphaned: 1, empty: 9 }),
    entity('2026-12-14', '2-31', 'coinbase', { slots: 900, orphaned: 1 }),
    entity('2026-12-14', '1', 'coinbase', { slots: 30, orphaned: 30 }),
    entity('2026-12-14', '0', 'unknown', { slots: 60, orphaned: 9 }),
  ];

  it('orders operators by orphaned slot-0 blocks, whatever their empty payloads, and leaves slot 1 out', () => {
    const list = operatorOutcomes(rows);
    expect(list.map(o => o.operator)).toEqual(['unknown', 'upbit', 'coinbase']);
    expect(list.find(o => o.operator === 'coinbase')?.rest.orphaned).toBe(1);
    expect(list.find(o => o.operator === 'upbit')?.slot0.slots).toBe(7);
  });

  it('names the operator with the most orphans among attributed ones only', () => {
    expect(topOrphanOperator(operatorOutcomes(rows))?.operator).toBe('upbit');
  });
});

describe('the fork day', () => {
  const FORK = Date.parse('2026-12-15T19:12:24Z') / 1000;
  const slot = (n: number, afterFork: number, status: string, outcome: string): FctSlotPayloadOutcome => ({
    slot: n,
    slot_in_epoch: n % 32,
    slot_start_date_time: FORK + afterFork,
    proposal_status: status,
    payload_outcome: outcome,
  });
  const fork = splitForkDay(
    '2026-12-15',
    FORK,
    [
      slot(4595680, -384, 'orphaned', 'missed'),
      slot(4595711, -12, 'canonical', 'full'),
      slot(4595712, 0, 'canonical', 'empty'),
      slot(4595713, 12, 'missed', 'missed'),
      slot(4595714, 24, 'canonical', 'full'),
    ],
    n => (n === 4595680 ? { operator: 'nimbus', client: 'nimbus', clientSource: 'graffiti' } : {})
  );
  const days = [
    position('2026-12-14', 0, { slots: 225, orphaned: 3 }),
    position('2026-12-15', 0, { slots: 225, orphaned: 5, empty: 7 }),
    position('2026-12-16', 0, { slots: 225, orphaned: 11, empty: 13 }),
  ];

  it('counts the first Gloas slot since the fork, and the slot before it before the fork', () => {
    const since = sumGroup(onSide([], fork, 'since'), '0');
    expect(since).toMatchObject({ slots: 1, blocks: 1, empty: 1, orphaned: 0 });
    expect(sumGroup(onSide([], fork, 'before'), '0')).toMatchObject({ slots: 1, orphaned: 1, empty: 0 });
    expect(sumGroup(onSide([], fork, 'before'), '2-31')).toMatchObject({ slots: 1, full: 1 });
  });

  it("replaces the fork day's mixed rollup row with its slots", () => {
    expect(sumGroup(onSide(days, fork, 'since'), '0')).toMatchObject({ slots: 226, orphaned: 11, empty: 14 });
    expect(sumGroup(onSide(days, fork, 'before'), '0')).toMatchObject({ slots: 226, orphaned: 4, empty: 0 });
  });

  it('keeps every day when the window holds no fork', () => {
    expect(sumGroup(onSide(days, undefined, 'since'), '0').slots).toBe(675);
  });

  it('gives each slot its proposer, and leaves one without attribution unknown', () => {
    expect(operatorOutcomes(fork.before)[0]).toMatchObject({ operator: 'nimbus', slot0: { orphaned: 1 } });
    expect(clientOutcomes(fork.before)[0]?.client).toBe('nimbus');
    expect(operatorOutcomes(fork.since).map(o => o.operator)).toEqual(['unknown']);
  });
});

describe('slot-0 arrivals', () => {
  const bucket = (
    day: string,
    group: string,
    status: string,
    lowerMs: number,
    blocks: number
  ): FctBlockFirstSeenHistogramBySlotInEpochDaily => ({
    day_start_date: day,
    slot_in_epoch_group: group,
    proposal_status: status,
    bucket_lower_ms: lowerMs,
    block_count: blocks,
  });
  const block = (day: string, ms: number): FctBlockFirstSeenAtEpochStart => ({
    slot_start_date_time: Date.parse(`${day}T06:00:00Z`) / 1000,
    first_seen_p50_ms: ms,
  });

  it('adds orphaned blocks to canonical ones and keeps the slot groups and days apart', () => {
    const rows = [
      bucket('2026-12-16', '0', 'canonical', 100, 3),
      bucket('2026-12-16', '0', 'orphaned', 100, 1),
      bucket('2026-12-16', '2-31', 'canonical', 100, 50),
      bucket('2026-12-14', '0', 'canonical', 100, 9),
    ];
    expect([...arrivalCounts(rows, '0', d => d > '2026-12-15')]).toEqual([[100, 4]]);
  });

  it('counts a bucket as arrived at its upper edge, and never reaches 100% when some blocks never arrived', () => {
    const counts = new Map([
      [0, 1],
      [200, 2],
    ]);
    expect(arrivedBy(counts, 300)).toEqual([
      [0, 0],
      [0.1, (1 / 3) * 100],
      [0.2, (1 / 3) * 100],
      [0.3, 100],
    ]);
    expect(arrivedBy(counts, 300, 6).at(-1)).toEqual([0.3, 50]);
    expect(arrivedBy(new Map(), 300)).toEqual([]);
  });

  it("takes an operator's blocks out of its day before reading everyone else's percentiles", () => {
    const rows = [bucket('2026-12-16', '0', 'canonical', 1000, 30), bucket('2026-12-16', '0', 'orphaned', 12_000, 10)];
    const late = Array.from({ length: 10 }, () => block('2026-12-16', 14_321));
    expect(arrivalBandWithout(rows, late, ['2026-12-16'])).toEqual([{ day: '2026-12-16', p10: 1010, p90: 1090 }]);
    expect(arrivalBandWithout(rows, [], ['2026-12-16'])[0]?.p90).toBeCloseTo(12_060);
  });

  it('leaves out a day with too few other blocks', () => {
    const rows = [bucket('2026-12-16', '0', 'canonical', 1000, 20)];
    expect(arrivalBandWithout(rows, [block('2026-12-16', 1099)], ['2026-12-16'])).toEqual([
      { day: '2026-12-16', p10: null, p90: null },
    ]);
  });
});

describe('first seen after the deadline', () => {
  const row = (
    day: string,
    group: string,
    status: string,
    blocks: number,
    after3: number,
    after4: number
  ): FctBlockFirstSeenBySlotInEpochDaily => ({
    day_start_date: day,
    slot_in_epoch_group: group,
    proposal_status: status,
    block_count: blocks,
    after_3s_block_count: after3,
    after_4s_block_count: after4,
  });
  const rows = [
    row('2026-12-14', '0', 'orphaned', 10, 9, 4),
    row('2026-12-15', '0', 'orphaned', 10, 9, 4),
    row('2026-12-15', '0', 'canonical', 200, 5, 1),
  ];

  it('uses the 4 s deadline before Gloas and the 3 s one from its first day', () => {
    const s = firstSeenSummary(rows, '0', '2026-12-15');
    expect(s.orphaned).toBe(20);
    expect(s.orphanedLate).toBe(4 + 9);
    expect(s.canonicalLate).toBe(5);
  });

  it('uses the 4 s deadline throughout on a network without Gloas', () => {
    expect(firstSeenSummary(rows, '0', undefined).orphanedLate).toBe(8);
  });
});

describe('clients', () => {
  const client = (
    group: string,
    name: string,
    source: string,
    counts: { slots: number; orphaned?: number; empty?: number }
  ): FctSlotPayloadOutcomeByClientDaily => ({
    ...entity('2026-12-14', group, 'x', counts),
    consensus_client: name,
    client_source: source,
  });
  const rows = [
    client('0', 'prysm', 'graffiti', { slots: 60, orphaned: 2 }),
    client('0', 'prysm', 'inferred', { slots: 20, orphaned: 3, empty: 1 }),
    client('1', 'prysm', 'graffiti', { slots: 80, orphaned: 40 }),
    client('2-31', 'prysm', 'graffiti', { slots: 2400, orphaned: 6 }),
    client('0', 'teku', 'graffiti', { slots: 30, orphaned: 1 }),
    client('0', 'unknown', 'none', { slots: 90, orphaned: 20 }),
  ];

  it('keeps proposals without a client as the last row, however many failures they have', () => {
    expect(clientOutcomes(rows).map(c => c.client)).toEqual(['prysm', 'teku', 'unknown']);
  });

  it('sums graffiti and inferred proposals of a client and leaves slot 1 out', () => {
    const prysm = clientOutcomes(rows)[0];
    expect(prysm?.slot0.slots).toBe(80);
    expect(failures(prysm!.slot0)).toBe(6);
    expect(prysm?.rest.slots).toBe(2400);
  });

  it('splits slot-0 failures by where their client came from', () => {
    expect(slot0FailuresBySource(rows)).toEqual({ graffiti: 3, inferred: 4, none: 20 });
  });

  it("names each client's attributed operator with the most slot-0 failures, never the unattributed one", () => {
    const pair = (
      group: string,
      name: string,
      operator: string,
      slots: number,
      orphaned: number
    ): FctSlotPayloadOutcomeByClientEntityDaily =>
      ({
        ...entity('2026-12-14', group, operator, { slots, orphaned }),
        consensus_client: name,
      }) as FctSlotPayloadOutcomeByClientEntityDaily;
    const top = topOperatorByClient([
      pair('0', 'prysm', 'unknown', 50, 9),
      pair('0', 'prysm', 'kiln', 20, 3),
      pair('0', 'prysm', 'figment', 30, 2),
      pair('2-31', 'prysm', 'kiln', 600, 1),
      pair('0', 'teku', 'kiln', 10, 0),
    ]);
    expect(top.get('prysm')?.operator).toBe('kiln');
    expect(top.get('prysm')?.rest.slots).toBe(600);
    expect(top.has('teku')).toBe(false);
  });
});

describe('timing', () => {
  const imp = (
    day: string,
    group: string,
    client: string,
    observations: number,
    toHead: number,
    split?: { n: number; toNewPayload: number }
  ): FctBlockImportBySlotInEpochDaily => ({
    day_start_date: day,
    slot_in_epoch_group: group,
    consensus_client: client,
    observation_count: observations,
    block_to_head_p50_ms: toHead,
    new_payload_observation_count: split?.n ?? 0,
    new_payload_p50_ms: split ? 30 : null,
    split_observation_count: split?.n ?? 0,
    arrival_to_new_payload_p50_ms: split?.toNewPayload ?? null,
    new_payload_to_head_p50_ms: split ? 100 : null,
  });
  const imports = [
    imp('2026-12-14', '0', 'prysm', 10, 100),
    imp('2026-12-15', '0', 'prysm', 30, 400),
    imp('2026-12-15', '0', 'lodestar', 60, 300, { n: 20, toNewPayload: 50 }),
    imp('2026-12-15', '2-31', 'lodestar', 900, 60),
    imp('2026-12-15', '2-31', 'prysm', 100, 200),
  ];
  const stage = (id: string, include?: (day: string) => boolean): TimingStage['byGroup'] | undefined =>
    timingStages([], imports, [], include).find(s => s.id === id)?.byGroup;

  it("weights each day's median by its own count, across days and clients", () => {
    // (10×100 + 30×400 + 60×300) / 100, where an unweighted mean of the three medians would be 267
    expect(stage('block-to-head')?.['0']).toEqual({ ms: 310, n: 100 });
  });

  it('weights the newPayload split by the observations that have one, not by every observation', () => {
    expect(stage('arrival-to-new-payload')?.['0']).toEqual({ ms: 50, n: 20 });
    expect(stage('arrival-to-new-payload')?.['2-31']).toEqual({ ms: null, n: 0 });
  });

  it('keeps only the included days', () => {
    expect(stage('block-to-head', d => d >= '2026-12-15')?.['0']).toEqual({ ms: 333, n: 90 });
  });

  it('takes first-seen times from canonical blocks only', () => {
    const firstSeen: FctBlockFirstSeenBySlotInEpochDaily[] = [
      {
        day_start_date: '2026-12-15',
        slot_in_epoch_group: '0',
        proposal_status: 'canonical',
        block_count: 200,
        first_seen_p50_ms: 1900,
      },
      {
        day_start_date: '2026-12-15',
        slot_in_epoch_group: '0',
        proposal_status: 'orphaned',
        block_count: 50,
        first_seen_p50_ms: 4000,
      },
    ];
    expect(timingStages(firstSeen, [], []).find(s => s.id === 'first-seen')?.byGroup['0']).toEqual({
      ms: 1900,
      n: 200,
    });
  });

  it("pools every day's delivered builder payloads before reading a percentile", () => {
    const payload = (
      day: string,
      lowerMs: number,
      count: number,
      row: Partial<FctBlockPayloadFirstSeenHistogramByBuilderDaily> = {}
    ): FctBlockPayloadFirstSeenHistogramByBuilderDaily => ({
      day_start_date: day,
      slot_in_epoch_group: '0',
      is_self_build: false,
      builder_index: 1,
      payload_outcome: 'full',
      is_seen: true,
      bucket_lower_ms: lowerMs,
      block_count: count,
      ...row,
    });
    const payloads = [
      payload('2026-12-16', 1000, 90),
      payload('2026-12-17', 1000, 10, { builder_index: 2 }),
      payload('2026-12-17', 5000, 10),
      payload('2026-12-17', 5000, 70, { is_self_build: true, builder_index: 0 }),
      payload('2026-12-17', 5000, 70, { payload_outcome: 'empty' }),
      payload('2026-12-17', 0, 70, { is_seen: false }),
      payload('2026-12-15', 5000, 70),
    ];
    const stages = timingStages([], [], payloads, d => d > '2026-12-15');
    // The 99th of 110 payloads is the 99th of the 100 in the first bucket; averaging the days' own p90s gives 1,815
    expect(stages.find(s => s.id === 'payload-seen-p90')?.byGroup['0']).toEqual({ ms: 1099, n: 110 });
    expect(stages.find(s => s.id === 'payload-seen')?.byGroup['0']).toEqual({ ms: 1055, n: 110 });
    expect(stages.find(s => s.id === 'payload-seen')?.byGroup['2-31']).toEqual({ ms: null, n: 0 });
  });

  it('splits block to head by receiving client, most observed first', () => {
    const clients = importByClient(imports);
    expect(clients.map(c => c.client)).toEqual(['lodestar', 'prysm']);
    expect(clients[1]?.slot0).toEqual({ ms: 325, n: 40 });
    expect(clients[1]?.rest).toEqual({ ms: 200, n: 100 });
  });
});

describe('formatRatio', () => {
  it('caps the ratio when the baseline is zero or tiny', () => {
    expect(formatRatio(0.02, 0)).toBe('>100×');
    expect(formatRatio(0.5, 0.001)).toBe('>100×');
    expect(formatRatio(0.059, 0.01)).toBe('5.9×');
    expect(formatRatio(0, 0)).toBeUndefined();
    expect(formatRatio(0 / 0, 0 / 0)).toBeUndefined();
  });
});
