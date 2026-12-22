import { describe, expect, it } from 'vitest';

import { NOW_MS } from '@/test-utils/time';
import {
  SCORECARD_METRICS,
  metricDataStart,
  scorecardDays,
  scorecardSpans,
  type ScorecardMetric,
  type ScorecardRows,
} from './scorecard';

const empty: ScorecardRows = {
  gasUsed: [],
  gasLimit: [],
  transactions: [],
  proposalStatus: [],
  outcomes: [],
  votes: [],
  firstSeen: [],
  blobs: [],
  blockSize: [],
  proposals: [],
  builders: [],
  accessLists: [],
  gasDimensions: [],
  contractSizes: [],
  failures: [],
};
const metric = (id: string): ScorecardMetric => SCORECARD_METRICS.find(m => m.id === id) as ScorecardMetric;

describe('scorecardSpans', () => {
  // NOW_MS is 2026-09-26 12:00 UTC
  it('takes the weeks either side of the fork day and the last 7 days', () => {
    expect(scorecardSpans({ epoch: 0, timestamp: 0, day: '2026-09-10' }, NOW_MS)).toEqual({
      before: { from: '2026-09-03', to: '2026-09-09' },
      after: { from: '2026-09-11', to: '2026-09-17' },
      latest: { from: '2026-09-19', to: '2026-09-25' },
    });
  });

  it('cuts the week after short at yesterday for a fork less than a week old', () => {
    const spans = scorecardSpans({ epoch: 0, timestamp: 0, day: '2026-09-22' }, NOW_MS);
    expect(spans.after).toEqual({ from: '2026-09-23', to: '2026-09-25' });
    expect(scorecardDays(spans)).toHaveLength(11);
  });
});

describe('SCORECARD_METRICS', () => {
  const span = { from: '2026-10-07', to: '2026-10-08' };

  it('weights per-day averages by blocks, not by days', () => {
    const rows = {
      ...empty,
      gasUsed: [
        { day_start_date: '2026-10-07', total_gas_used: 100e6 * 1_000, block_count: 1_000 },
        { day_start_date: '2026-10-08', total_gas_used: 40e6 * 3_000, block_count: 3_000 },
        { day_start_date: '2026-10-09', total_gas_used: 999e9, block_count: 1 },
      ],
    };
    // (100M × 1,000 + 40M × 3,000) / 4,000 = 55M, where averaging the days would give 70M
    expect(metric('gas-used').value(rows, span)).toBe(55e6);
    expect(metric('gas-used').format(55e6)).toBe('55.0M');
  });

  it('keeps missed and orphaned slots apart, and empty slots a share of the same slots', () => {
    const rows = {
      ...empty,
      proposalStatus: [
        { day_start_date: '2026-10-07', status: 'canonical', slot_count: 3_700 },
        { day_start_date: '2026-10-07', status: 'missed', slot_count: 280 },
        { day_start_date: '2026-10-07', status: 'orphaned', slot_count: 20 },
        { day_start_date: '2026-10-08', status: 'missed', slot_count: 4_000 },
        { day_start_date: '2026-10-09', status: 'orphaned', slot_count: 999 },
      ],
      builders: [
        { day_start_date: '2026-10-07', is_self_build: true, blocks_won: 700, withheld_count: 3 },
        { day_start_date: '2026-10-07', is_self_build: false, blocks_won: 3_000, withheld_count: 1 },
      ],
    };
    expect(metric('missed').value(rows, span)).toBe(4_280 / 8_000);
    expect(metric('orphaned').value(rows, span)).toBe(20 / 8_000);
    expect(metric('empty-slots').value(rows, span)).toBe(4 / 8_000);
    expect(metric('empty-slots').value({ ...rows, builders: [] }, span)).toBeNull();
    expect(metric('orphaned').format(0.00002)).toBe('<0.01%');
  });

  it('adds orphaned and empty slots, but not missed ones', () => {
    const rows = {
      ...empty,
      outcomes: [
        {
          day_start_date: '2026-10-07',
          slot_in_epoch: 0,
          slot_count: 100,
          orphaned_block_count: 4,
          empty_payload_count: 3,
          missed_slot_count: 50,
        },
        { day_start_date: '2026-10-08', slot_in_epoch: 1, slot_count: 900, orphaned_block_count: 1 },
      ],
    };
    expect(metric('failed').value(rows, span)).toBe(0.008);
  });

  it('counts self-builds as the consensus blocks no relay or external builder delivered', () => {
    const rows = {
      ...empty,
      proposals: [
        {
          day_start_date: '2026-10-07',
          layer: 'consensus',
          client: 'lighthouse',
          block_count: 3_000,
          mev_block_count: 500,
        },
        { day_start_date: '2026-10-08', layer: 'consensus', client: 'prysm', block_count: 1_000, mev_block_count: 500 },
        {
          day_start_date: '2026-10-08',
          layer: 'execution',
          client: 'geth',
          block_count: 4_000,
          mev_block_count: 4_000,
        },
      ],
    };
    // 1 − 1,000 MEV-boost blocks ÷ 4,000 consensus blocks; the execution-layer row counts the same blocks again
    expect(metric('self-built').value(rows, span)).toBe(0.75);
    expect(metric('self-built').value(rows, { from: '2026-10-09', to: '2026-10-09' })).toBeNull();
  });

  it('caps parallel speedup at one over the block-weighted median critical path share', () => {
    const rows = {
      ...empty,
      accessLists: [
        { day_start_date: '2026-10-07', block_count: 1_000, p50_critical_path_share: 0.1 },
        { day_start_date: '2026-10-08', block_count: 3_000, p50_critical_path_share: 0.02 },
      ],
    };
    // 4,000 ÷ (0.1 × 1,000 + 0.02 × 3,000) = 4,000 ÷ 160 = 25
    expect(metric('speedup').value(rows, span)).toBeCloseTo(25);
    expect(metric('speedup').format(21.34)).toBe('21.3×');
  });

  it('leaves days without a median share out of both sides of the speedup', () => {
    const rows = {
      ...empty,
      accessLists: [
        { day_start_date: '2026-10-07', block_count: 7_000, p50_critical_path_share: 0.05 },
        { day_start_date: '2026-10-08', block_count: 7_000, p50_critical_path_share: 0 },
        { day_start_date: '2026-10-09', block_count: 7_000 },
      ],
    };
    // Only Oct 7 counts: 7,000 ÷ (0.05 × 7,000) = 20, not 21,000 ÷ 350 = 60
    expect(metric('speedup').value(rows, { from: '2026-10-07', to: '2026-10-09' })).toBeCloseTo(20);
  });

  it('averages contracts over 24 KiB over every day of the span, since days without a deployment have no row', () => {
    const rows = {
      ...empty,
      contractSizes: [
        { day_start_date: '2026-10-07', above_24kib_count: 3 },
        { day_start_date: '2026-10-08', above_24kib_count: 0 },
      ],
    };
    expect(metric('large-contracts').value(rows, span)).toBe(1.5);
    // Oct 9 had no deployment and so no row: 3 contracts over 3 days
    expect(metric('large-contracts').value(rows, { from: '2026-10-07', to: '2026-10-09' })).toBe(1);
    expect(metric('large-contracts').value(rows, { from: '2026-10-08', to: '2026-10-09' })).toBe(0);
    expect(metric('large-contracts').format(1.5)).toBe('1.5');
    expect(metric('large-contracts').format(307)).toBe('307');
    expect(metric('large-contracts').format(0)).toBe('0');
  });

  it('weights state gas by the blocks with a gas split, leaving the rest out', () => {
    const rows = {
      ...empty,
      gasDimensions: [
        {
          day_start_date: '2026-10-07',
          block_count: 7_200,
          no_split_block_count: 7_100,
          avg_state_target_utilisation: 0.5,
        },
        {
          day_start_date: '2026-10-08',
          block_count: 7_200,
          no_split_block_count: 0,
          avg_state_target_utilisation: 0.1,
        },
      ],
    };
    // (0.5 × 100 + 0.1 × 7,200) / 7,300, where weighting by every block would give 0.3
    expect(metric('state-gas').value(rows, span)).toBeCloseTo(770 / 7_300);
  });

  it('fills the gas limit across days with different limits', () => {
    const rows = {
      ...empty,
      gasUsed: [
        { day_start_date: '2026-10-07', total_gas_used: 30e6 * 1_000 },
        { day_start_date: '2026-10-08', total_gas_used: 90e6 * 1_000 },
      ],
      gasLimit: [
        { day_start_date: '2026-10-07', total_gas_limit: 60e6 * 1_000, block_count: 1_000 },
        { day_start_date: '2026-10-08', total_gas_limit: 300e6 * 1_000, block_count: 1_000 },
      ],
    };
    // 120M ÷ 360M of gas, where averaging each day's 50% and 30% would give 40%
    expect(metric('gas-fill').value(rows, span)).toBeCloseTo(1 / 3);
    expect(metric('gas-limit').value(rows, span)).toBe(180e6);
  });

  it('has no value for a span without rows', () => {
    expect(metric('missed').value(empty, span)).toBeNull();
  });
});

describe('metricDataStart', () => {
  const days = ['2026-10-01', '2026-10-02', '2026-10-03', '2026-12-04', '2026-12-05', '2026-12-06'];
  const before = { from: '2026-10-01', to: '2026-10-03' };

  it('names the first day when a fetched day before it came back empty', () => {
    const rows = {
      ...empty,
      blockSize: [
        { day_start_date: '2026-12-06', total_size: 1, block_count: 1 },
        { day_start_date: '2026-12-05', total_size: 1, block_count: 1 },
      ],
    };
    expect(metricDataStart(metric('block-size'), rows, before, days)).toBe('2026-12-05');
  });

  it('names no day when the rows start on the first fetched day of a span', () => {
    const rows = { ...empty, gasDimensions: [{ day_start_date: '2026-12-04', block_count: 1 }] };
    expect(metricDataStart(metric('state-gas'), rows, before, days)).toBeNull();
  });

  it('names no day for a span that has rows, or for a table without any', () => {
    const rows = { ...empty, blockSize: [{ day_start_date: '2026-10-02', block_count: 0 }] };
    expect(metricDataStart(metric('block-size'), rows, before, days)).toBeNull();
    expect(metricDataStart(metric('block-size'), empty, before, days)).toBeNull();
  });

  it('takes the latest first day of the tables a measure needs', () => {
    const rows = {
      ...empty,
      gasUsed: [{ day_start_date: '2026-10-03' }, { day_start_date: '2026-12-04' }],
      gasLimit: [{ day_start_date: '2026-12-05' }],
    };
    const span = { from: '2026-10-01', to: '2026-10-02' };
    expect(metricDataStart(metric('gas-fill'), rows, span, days)).toBe('2026-12-05');
  });
});
