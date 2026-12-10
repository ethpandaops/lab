import { describe, expect, it } from 'vitest';

import { NOW_MS } from '@/test-utils/time';
import {
  SCORECARD_METRICS,
  scorecardDays,
  scorecardSpans,
  type ScorecardMetric,
  type ScorecardRows,
} from './scorecard';

const empty: ScorecardRows = {
  gasUsed: [],
  gasLimit: [],
  transactions: [],
  missedSlots: [],
  blobs: [],
  blockSize: [],
  payloadStatus: [],
  builders: [],
  accessLists: [],
  gasDimensions: [],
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

  it('counts delivered payloads and self-builds as shares', () => {
    const rows = {
      ...empty,
      payloadStatus: [
        { day_start_date: '2026-10-07', status: 'delivered', slot_count: 7_000 },
        { day_start_date: '2026-10-07', status: 'absent', slot_count: 100 },
      ],
      builders: [
        { day_start_date: '2026-10-08', is_self_build: true, blocks_won: 3_000 },
        { day_start_date: '2026-10-08', is_self_build: false, blocks_won: 1_000 },
      ],
    };
    expect(metric('payload-delivered').value(rows, span)).toBeCloseTo(7_000 / 7_100);
    expect(metric('self-built').value(rows, span)).toBe(0.75);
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
