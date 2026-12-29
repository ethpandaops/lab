import { describe, expect, it } from 'vitest';

import type {
  DimBuilder,
  FctBlockPayloadFirstSeenHistogramByBuilderDaily,
  FctBuilderPerformanceDaily,
} from '@/api/types.gen';
import {
  builderLedger,
  dailyShares,
  effectiveBuilders,
  hasBuilderBlocks,
  operatorSlots,
  operatorsOf,
  payloadArrivals,
  payloadSenders,
  selfBuiltByOperator,
  weiToEth,
} from './builders';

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

const rows = [
  row({ builder_index: 12, blocks_won: 30, paid_count: 30, value: eth(1.8), paid_value: eth(1.8) }),
  row({
    builder_index: 0,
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
  row({ builder_index: 0, is_self_build: true, blocks_won: 20 }),
  row({
    day_start_date: '2026-12-08',
    builder_index: 0,
    blocks_won: 20,
    paid_count: 2,
    value: eth(0.1),
    paid_value: eth(0.1),
    avg_settlement_delay_slots: 4,
    max_settlement_delay_slots: 7,
  }),
  row({ day_start_date: '2026-12-08', builder_index: 7, blocks_won: 10 }),
  row({ day_start_date: '2026-12-08', builder_index: 5, blocks_won: 10, execution_payment: eth(0.25) }),
];

describe('weiToEth', () => {
  it('reads wei strings past the safe integer range to the gwei', () => {
    expect(weiToEth('60000000000000000')).toBe(0.06);
    expect(weiToEth('12345678901234000000000')).toBe(12345.678901234);
    expect(weiToEth(undefined)).toBe(0);
  });
});

const GENESIS = 1655733600;
/** The first epoch of a UTC day */
const epochOf = (day: string): number => Math.ceil((Date.parse(`${day}T00:00:00Z`) / 1000 - GENESIS) / 384);

const NFLAIG = '0x8f614cdb61e37b6f18d9705942c93fa86b04d711';
const MIGALABS = '0x86f57a9a5eb730037365c4edff2d4fca77343def';
const UNLABELLED = '0xa214fd87626b00349f457154382c6ec6a2659d1c';

const builder = (overrides: Partial<DimBuilder>): DimBuilder => ({ deposit_epoch: 0, label: '', ...overrides });

const builders = [
  builder({ builder_index: 0, execution_address: NFLAIG, operator: 'builder.nflaig.eth' }),
  builder({
    builder_index: 7,
    execution_address: NFLAIG.toUpperCase().replace('0X', '0x'),
    operator: 'builder.nflaig.eth',
  }),
  builder({ builder_index: 12, execution_address: MIGALABS, operator: 'rbuilder.migalabs.eth' }),
];
const operatorOf = operatorsOf(builders, GENESIS);
const byIndex = operatorsOf([], GENESIS);

describe('operatorsOf', () => {
  const at = (list: DimBuilder[], overrides: Partial<FctBuilderPerformanceDaily>): string | undefined =>
    operatorsOf(list, GENESIS)(row(overrides))?.name;

  it('groups indexes sharing an execution address into one operator, whatever its case', () => {
    expect(operatorOf(row({ builder_index: 7 }))).toEqual(operatorOf(row({ builder_index: 0 })));
    expect(operatorOf(row({ builder_index: 7 }))).toMatchObject({
      name: 'builder.nflaig.eth',
      address: NFLAIG,
    });
    expect(operatorOf(row({ builder_index: 12 }))?.name).toBe('rbuilder.migalabs.eth');
  });

  it('keeps self-builds apart from builder 0, whose index they share', () => {
    expect(operatorOf(row({ builder_index: 0, is_self_build: true }))).toBeNull();
  });

  it('names an index dim_builder does not know by its index', () => {
    expect(operatorOf(row({ builder_index: 15 }))).toMatchObject({
      name: 'Builder 15',
      address: null,
    });
    expect(byIndex(row({ builder_index: 12 }))?.name).toBe('Builder 12');
  });

  it('shows the shortened address of an operator without a label', () => {
    expect(
      at([builder({ builder_index: 1, execution_address: UNLABELLED, operator: UNLABELLED })], { builder_index: 1 })
    ).toBe('0xa214...9d1c');
  });

  it('tells apart operators that claim the same label by their address', () => {
    const impostor = builder({ builder_index: 3, execution_address: UNLABELLED, operator: 'rbuilder.migalabs.eth' });
    const names = operatorsOf([...builders, impostor], GENESIS);
    expect(names(row({ builder_index: 12 }))?.name).toBe('rbuilder.migalabs.eth (0x86f5...3def)');
    expect(names(row({ builder_index: 3 }))?.name).toBe('rbuilder.migalabs.eth (0xa214...9d1c)');
  });

  it('adds the address to a label the page already uses for something else', () => {
    for (const label of ['Self-built', 'Other operators', 'Builder 3']) {
      const claimed = [builder({ builder_index: 1, execution_address: UNLABELLED, operator: label })];
      expect(at(claimed, { builder_index: 1 })).toBe(`${label} (0xa214...9d1c)`);
    }
  });

  it('gives a reused index to the builder deposited at or before the day', () => {
    const reused = [
      builder({ builder_index: 4, execution_address: NFLAIG, operator: 'builder.nflaig.eth' }),
      builder({
        builder_index: 4,
        execution_address: MIGALABS,
        operator: 'rbuilder.migalabs.eth',
        deposit_epoch: epochOf('2026-12-08'),
      }),
    ];
    expect(at(reused, { builder_index: 4, day_start_date: '2026-12-07' })).toBe('builder.nflaig.eth');
    expect(at(reused, { builder_index: 4, day_start_date: '2026-12-08' })).toBe('rbuilder.migalabs.eth');
  });

  it('keeps the days before every registration dim_builder has for an index apart', () => {
    const late = [builder({ builder_index: 4, execution_address: NFLAIG, deposit_epoch: epochOf('2026-12-08') })];
    expect(operatorsOf(late, GENESIS)(row({ builder_index: 4, day_start_date: '2026-12-07' }))).toMatchObject({
      name: 'Builder 4 (earlier registration)',
      address: null,
    });
  });
});

describe('builderLedger', () => {
  const ledger = builderLedger(rows, operatorOf);

  it('sums an operator across days and indexes apart from self-builds, self-builds last', () => {
    expect(ledger.map(r => [r.operator?.name ?? null, r.builderIndexes, r.blocks])).toEqual([
      ['builder.nflaig.eth', [0, 7], 40],
      ['rbuilder.migalabs.eth', [12], 30],
      ['Builder 5', [5], 10],
      [null, [], 20],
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
    expect(ledger[0]).toMatchObject({ unpaid: 1, emptySlots: 1, paidEth: 0.6 });
    expect(ledger[2]?.trustedPaymentEth).toBe(0.25);
  });

  it('has a row per index without dim_builder', () => {
    expect(new Map(builderLedger(rows, byIndex).map(r => [r.operator?.name ?? null, r.blocks]))).toEqual(
      new Map([
        ['Builder 0', 30],
        ['Builder 12', 30],
        ['Builder 7', 10],
        ['Builder 5', 10],
        [null, 20],
      ])
    );
  });
});

describe('dailyShares', () => {
  it('splits each day into the top operators, the rest and self-builds', () => {
    const shares = dailyShares(rows, ['2026-12-07', '2026-12-08', '2026-12-09'], operatorOf, 1);
    expect(shares.map(s => [s.name, s.key, s.rank])).toEqual([
      ['builder.nflaig.eth', NFLAIG, 0],
      ['Other operators', 'other', null],
      ['Self-built', null, null],
    ]);
    expect(shares.map(s => s.values)).toEqual([
      [16.67, 75, null],
      [50, 25, null],
      [33.33, 0, null],
    ]);
  });

  it('ranks the top operators by blocks over the range, not by builder index', () => {
    const shares = dailyShares(rows, ['2026-12-07', '2026-12-08'], operatorOf, 3);
    expect(shares.map(s => [s.name, s.rank])).toEqual([
      ['builder.nflaig.eth', 0],
      ['rbuilder.migalabs.eth', 1],
      ['Builder 5', 2],
      ['Self-built', null],
    ]);
  });

  it('calls the rest other builders without dim_builder', () => {
    const shares = dailyShares(rows, ['2026-12-07'], byIndex, 1);
    expect(shares.find(s => s.key === 'other')?.name).toBe('Other builders');
  });
});

describe('operatorSlots', () => {
  it('gives each execution address one slot, in the order of its lowest builder index', () => {
    // Listed out of order: MIGALABS at 12, NFLAIG at 7 and 0 (one address in two cases), UNLABELLED at 1
    const slots = operatorSlots([
      builder({ builder_index: 12, execution_address: MIGALABS }),
      ...builders.slice(0, 2).reverse(),
      builder({ builder_index: 1, execution_address: UNLABELLED }),
    ]);
    expect([...slots]).toEqual([
      [NFLAIG, 0],
      [UNLABELLED, 1],
      [MIGALABS, 2],
    ]);
  });
});

describe('effectiveBuilders', () => {
  const days = ['2026-12-07', '2026-12-08', '2026-12-09'];

  it('is 1 / HHI of external operators, leaving self-builds out', () => {
    // Dec 7: 30 and 10 blocks, so 1.6; Dec 8: builder.nflaig.eth's 20 and 10 on two indexes are one operator of 30
    expect(effectiveBuilders(rows, days, operatorOf)).toEqual([1.6, 1.6, null]);
  });

  it('counts indexes without dim_builder', () => {
    // Dec 8: 20, 10 and 10 blocks on three indexes, so HHI 0.375 and 2.67 builders
    expect(effectiveBuilders(rows, days, byIndex)).toEqual([1.6, 2.67, null]);
  });
});

describe('selfBuiltByOperator', () => {
  it("counts an operator's blocks no builder won as self-built, and puts the rest in one last row", () => {
    const proposers = [
      { operator_organisation: 'operator-a' },
      { operator_organisation: 'operator-a' },
      { operator_organisation: 'operator-b' },
    ];
    const proposals = [
      { operator_organisation: 'operator-a', organisation: 'operator-a', block_count: 100, mev_block_count: 95 },
      { operator_organisation: 'operator-a', organisation: 'etherfi', block_count: 10, mev_block_count: 9 },
      { operator_organisation: 'operator-b', block_count: 4, mev_block_count: 0 },
    ];
    expect(selfBuiltByOperator(proposers, proposals, { empty: 3, blocks: 50 })).toEqual([
      { operator: 'operator-a', empty: 2, blocks: 6 },
      { operator: 'operator-b', empty: 1, blocks: 4 },
      { operator: null, empty: 0, blocks: 40 },
    ]);
    expect(selfBuiltByOperator(proposers, proposals, { empty: 3, blocks: 50 }, 1).at(-1)).toEqual({
      operator: null,
      empty: 1,
      blocks: 44,
    });
  });
});

describe('payload arrivals', () => {
  const arrival = (
    overrides: Partial<FctBlockPayloadFirstSeenHistogramByBuilderDaily>
  ): FctBlockPayloadFirstSeenHistogramByBuilderDaily => ({
    day_start_date: '2026-12-16',
    slot_in_epoch_group: '2-31',
    is_self_build: false,
    builder_index: 0,
    payload_outcome: 'full',
    is_seen: true,
    bucket_lower_ms: 1000,
    block_count: 1,
    ...overrides,
  });
  // Builders 0 and 3 are one operator, and builder 0 is not a self-build
  const operatorOf = operatorsOf(
    [
      { builder_index: 0, execution_address: '0xaa', operator: 'north', deposit_epoch: 0 },
      { builder_index: 3, execution_address: '0xaa', operator: 'north', deposit_epoch: 0 },
      { builder_index: 7, execution_address: '0xbb', operator: 'south', deposit_epoch: 0 },
    ],
    0
  );
  const rows = [
    arrival({ block_count: 40 }),
    arrival({ builder_index: 3, block_count: 10, bucket_lower_ms: 5000 }),
    arrival({
      builder_index: 3,
      slot_in_epoch_group: '0',
      payload_outcome: 'empty',
      is_seen: false,
      bucket_lower_ms: 0,
      block_count: 2,
    }),
    arrival({
      builder_index: 3,
      slot_in_epoch_group: '0',
      payload_outcome: 'empty',
      bucket_lower_ms: 6100,
      block_count: 3,
    }),
    arrival({ builder_index: 3, slot_in_epoch_group: '1', block_count: 5 }),
    arrival({ builder_index: 7, slot_in_epoch_group: '0', block_count: 9 }),
    arrival({ is_self_build: true, payload_outcome: 'empty', is_seen: false, bucket_lower_ms: 0, block_count: 4 }),
  ];

  it("sums an operator's builders, keeps slot 1 out of slots 2–31, and self-builds apart from builder 0", () => {
    const senders = payloadSenders(rows, operatorOf);
    expect(senders.find(s => s.sender?.name === 'north')).toMatchObject({
      slot0: { empty: 5, blocks: 5 },
      rest: { empty: 0, blocks: 50 },
      all: { empty: 5, blocks: 60 },
      slot0EmptySeen: 3,
    });
    expect(senders.find(s => s.sender === null)).toMatchObject({ rest: { empty: 4, blocks: 4 }, slot0EmptySeen: 0 });
  });

  it('counts a payload no node saw among the blocks but not among the arrivals, and leaves self-builds out', () => {
    const slot0 = payloadArrivals(rows, operatorOf, group => group === '0');
    expect(slot0.map(b => [b.operator.name, b.blocks])).toEqual([
      ['south', 9],
      ['north', 5],
    ]);
    expect([...slot0[1]!.seen]).toEqual([[6100, 3]]);
    expect(payloadArrivals(rows, operatorOf, group => group !== '0', 1).map(b => b.blocks)).toEqual([55]);
  });
});

describe('hasBuilderBlocks', () => {
  const selfBuilt = row({ builder_index: 0, is_self_build: true, blocks_won: 100, delivered_count: 98 });
  const genesisBid = row({ builder_index: 0, blocks_won: 1, withheld_count: 1 });

  it("leaves out self-builds and the genesis block's empty bid", () => {
    expect(hasBuilderBlocks([selfBuilt, genesisBid])).toBe(false);
  });

  it('counts a delivered payload, whatever it paid, and a bid with a value or payment whose payload was withheld', () => {
    expect(hasBuilderBlocks([selfBuilt, row({ blocks_won: 1, delivered_count: 1 })])).toBe(true);
    expect(hasBuilderBlocks([selfBuilt, row({ blocks_won: 1, withheld_count: 1, value: eth(0.01) })])).toBe(true);
    expect(hasBuilderBlocks([selfBuilt, row({ blocks_won: 1, withheld_count: 1, execution_payment: eth(0.01) })])).toBe(
      true
    );
  });
});
