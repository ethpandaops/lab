import { describe, expect, it } from 'vitest';
import type {
  FctBlockFirstSeenBySlotInEpochDaily,
  FctBlockImportBySlotInEpochDaily,
  FctSlotPayloadOutcomeByClientDaily,
  FctSlotPayloadOutcomeByClientEntityDaily,
  FctSlotPayloadOutcomeByEntityDaily,
  FctSlotPayloadOutcomeBySlotInEpochDaily,
} from '@/api/types.gen';
import {
  clientOutcomes,
  dailyPoints,
  entityOutcomes,
  failures,
  firstSeenSummary,
  formatRatio,
  importByClient,
  largestFailingEntity,
  slot0FailuresBySource,
  sumByPosition,
  sumGroup,
  timingStages,
  topOperatorByClient,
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

  it('limits a sum to the given days, for the split at Gloas', () => {
    const before = sumGroup(rows, '0', d => d < '2026-12-15');
    expect(before.slots).toBe(225);
    expect(failures(before)).toBe(3);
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

describe('entities', () => {
  const rows = [
    entity('2026-12-14', '0', 'upbit', { slots: 4, orphaned: 3 }),
    entity('2026-12-15', '0', 'upbit', { slots: 3, orphaned: 2 }),
    entity('2026-12-14', '2-31', 'upbit', { slots: 120 }),
    entity('2026-12-14', '0', 'coinbase', { slots: 30, orphaned: 1, empty: 1 }),
    entity('2026-12-14', '2-31', 'coinbase', { slots: 900, orphaned: 1 }),
    entity('2026-12-14', '1', 'coinbase', { slots: 30, orphaned: 30 }),
    entity('2026-12-14', '0', 'unknown', { slots: 60, orphaned: 9 }),
  ];

  it('orders entities by slot-0 failures and leaves slot 1 out', () => {
    const list = entityOutcomes(rows);
    expect(list.map(e => e.operatorOrganisation)).toEqual(['unknown', 'upbit', 'coinbase']);
    expect(list.find(e => e.operatorOrganisation === 'coinbase')?.rest.orphaned).toBe(1);
    expect(list.find(e => e.operatorOrganisation === 'upbit')?.slot0.slots).toBe(7);
  });

  it('names the largest failing entity among attributed ones only', () => {
    expect(largestFailingEntity(entityOutcomes(rows))?.operatorOrganisation).toBe('upbit');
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

  it('counts slot-0 coverage by proposals and leaves slot 1 out', () => {
    const prysm = clientOutcomes(rows)[0];
    expect(prysm?.slot0Sources).toEqual({ graffiti: 60, inferred: 20, none: 0 });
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
