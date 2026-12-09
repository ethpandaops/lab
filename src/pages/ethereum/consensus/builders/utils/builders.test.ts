import { describe, expect, it } from 'vitest';

import type { FctBuilderPerformanceDaily } from '@/api/types.gen';
import { builderLedger, dailyShares, effectiveBuilders, weiToEth } from './builders';

const GWEI = 1_000_000_000n;
const eth = (value: number): string => (BigInt(Math.round(value * 1e9)) * GWEI).toString();

const row = (overrides: Partial<FctBuilderPerformanceDaily>): FctBuilderPerformanceDaily => ({
  day_start_date: '2026-12-07',
  is_self_build: false,
  blocks_won: 0,
  delivered_count: 0,
  withheld_count: 0,
  paid_count: 0,
  unpaid_count: 0,
  value: '0',
  paid_value: '0',
  unpaid_value: '0',
  execution_payment: '0',
  avg_settlement_delay_slots: null,
  max_settlement_delay_slots: null,
  ...overrides,
});

// The API quotes builder_index (see api-config), so rows carry it as a string at runtime
const SELF = '18446744073709551615' as unknown as number;
const index = (i: number): number => String(i) as unknown as number;

const rows = [
  row({ builder_index: index(12), blocks_won: 30, paid_count: 30, value: eth(1.8), paid_value: eth(1.8) }),
  row({
    builder_index: index(0),
    blocks_won: 10,
    withheld_count: 1,
    paid_count: 8,
    unpaid_count: 1,
    value: eth(0.6),
    paid_value: eth(0.5),
    unpaid_value: eth(0.06),
    avg_settlement_delay_slots: 1,
    max_settlement_delay_slots: 1,
  }),
  row({ builder_index: SELF, is_self_build: true, blocks_won: 20 }),
  row({
    day_start_date: '2026-12-08',
    builder_index: index(0),
    blocks_won: 30,
    paid_count: 2,
    value: eth(0.1),
    paid_value: eth(0.1),
    avg_settlement_delay_slots: 4,
    max_settlement_delay_slots: 7,
  }),
  row({ day_start_date: '2026-12-08', builder_index: index(5), blocks_won: 10, execution_payment: eth(0.25) }),
];

describe('weiToEth', () => {
  it('reads wei strings past the safe integer range to the gwei', () => {
    expect(weiToEth('60000000000000000')).toBe(0.06);
    expect(weiToEth('12345678901234000000000')).toBe(12345.678901234);
    expect(weiToEth(undefined)).toBe(0);
  });
});

describe('builderLedger', () => {
  const ledger = builderLedger(rows);

  it('sums a builder across days, most blocks first and self-builds last', () => {
    expect(ledger.map(r => [r.builderIndex, r.blocks])).toEqual([
      [0, 40],
      [12, 30],
      [5, 10],
      [null, 20],
    ]);
    expect(ledger[0]?.share).toBe(0.4);
  });

  it('weights the settlement delay by paid bids, not by days', () => {
    // 8 bids paid after 1 slot and 2 after 4 slots: (8 + 8) / 10, where a per-day mean would give 2.5
    expect(ledger[0]?.avgDelaySlots).toBeCloseTo(1.6);
    expect(ledger[0]?.maxDelaySlots).toBe(7);
    expect(ledger[1]?.avgDelaySlots).toBeNull();
  });

  it('keeps paid, unpaid and in-payload payments apart', () => {
    expect(ledger[0]).toMatchObject({ paid: 10, unpaid: 1, withheld: 1, paidEth: 0.6, unpaidEth: 0.06 });
    expect(ledger[2]?.trustedEth).toBe(0.25);
  });
});

describe('dailyShares', () => {
  it('splits each day into the top builders, the rest and self-builds', () => {
    const shares = dailyShares(rows, ['2026-12-07', '2026-12-08', '2026-12-09'], 1);
    expect(shares.map(s => s.name)).toEqual(['Builder 0', 'Other builders', 'Self-built']);
    expect(shares.map(s => s.values)).toEqual([
      [16.67, 75, null],
      [50, 25, null],
      [33.33, 0, null],
    ]);
  });
});

describe('effectiveBuilders', () => {
  it('is 1 / HHI of external builders by index, leaving self-builds out', () => {
    // Dec 7: 30 and 10 blocks, so HHI 0.625 and 1.6 builders; Dec 8: 30 and 10 again
    expect(effectiveBuilders(rows, ['2026-12-07', '2026-12-08', '2026-12-09'])).toEqual([1.6, 1.6, null]);
  });
});
