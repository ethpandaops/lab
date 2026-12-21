import { describe, expect, it } from 'vitest';
import type {
  FctBlockFirstSeenBySlotInEpochDaily,
  FctSlotPayloadOutcomeByEntityDaily,
  FctSlotPayloadOutcomeBySlotInEpochDaily,
} from '@/api/types.gen';
import {
  dailyPoints,
  entityOutcomes,
  failures,
  firstSeenSummary,
  formatRatio,
  largestFailingEntity,
  sumByPosition,
  sumGroup,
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

describe('formatRatio', () => {
  it('caps the ratio when the baseline is zero or tiny', () => {
    expect(formatRatio(0.02, 0)).toBe('>100×');
    expect(formatRatio(0.5, 0.001)).toBe('>100×');
    expect(formatRatio(0.059, 0.01)).toBe('5.9×');
    expect(formatRatio(0, 0)).toBeUndefined();
    expect(formatRatio(0 / 0, 0 / 0)).toBeUndefined();
  });
});
