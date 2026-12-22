import { describe, expect, it } from 'vitest';
import {
  buildFailureSeries,
  buildStateSetSeries,
  buildWaitSeries,
  gasPerSplitBlock,
  getChunkIndex,
  getChunkLabel,
  mostBlocksEmptyOrFull,
  opcodeOpsStats,
  periodTps,
  splitGapWarning,
  timedRows,
  waitAxisMax,
} from './overview.utils';

describe('getChunkIndex', () => {
  it('puts a round gas limit target in the band that starts at it', () => {
    expect(getChunkLabel(getChunkIndex(60_000_000))).toBe('60–74M');
    expect(getChunkLabel(getChunkIndex(59_000_000))).toBe('45–59M');
    expect(getChunkLabel(getChunkIndex(36_000_000))).toBe('36–44M');
    expect(getChunkLabel(getChunkIndex(30_000_000))).toBe('30–35M');
    expect(getChunkLabel(getChunkIndex(29_000_000))).toBe('<30M');
    expect(getChunkLabel(getChunkIndex(75_000_000))).toBe('75–99M');
    expect(getChunkLabel(getChunkIndex(100_000_000))).toBe('100–199M');
    expect(getChunkLabel(getChunkIndex(200_000_000))).toBe('≥200M');
  });
});

describe('periodTps', () => {
  it('divides total transactions by total seconds rather than averaging per-block ratios', () => {
    // mainnet fct_execution_tps_daily 2021-06-01: avg_tps 37.9 (mean of per-block ratios)
    const tps = periodTps({ avg_tps: 37.9053, total_transactions: 1_274_161, total_seconds: 86_392 });
    expect(tps).toBeCloseTo(14.75, 2);
  });

  it('has no value for a period without elapsed time', () => {
    expect(periodTps({ total_transactions: 10, total_seconds: 0 })).toBeNull();
  });
});

describe('timedRows', () => {
  it('drops a row dated before the first Ethereum block instead of stretching the axis back to 1970', () => {
    // mainnet fct_execution_gas_used_daily had a 1970-01-01 row for the genesis block (timestamp 0)
    const { times } = timedRows(
      [{ day_start_date: '1970-01-01' }, { day_start_date: '2015-07-30' }, { day_start_date: '2015-07-31' }],
      86_400
    );
    expect(times).toEqual([Date.UTC(2015, 6, 30) / 1000, Date.UTC(2015, 6, 31) / 1000]);
  });

  it('breaks the line at a gap with one empty point, not one per missing bucket', () => {
    const hour = 3600;
    const start = Date.UTC(2026, 10, 1) / 1000;
    const { times, byTime } = timedRows(
      [
        { hour_start_date_time: start + 10 * hour },
        { hour_start_date_time: start },
        { hour_start_date_time: start + hour },
      ],
      hour
    );
    expect(times).toEqual([start, start + hour, start + 2 * hour, start + 10 * hour]);
    expect(byTime.has(start + 2 * hour)).toBe(false);
  });
});

const DAY = 86_400;
const dec14 = Date.UTC(2026, 11, 14) / 1000;

describe('gasPerSplitBlock', () => {
  it('averages over the blocks with a gas split, and has no value before Glamsterdam', () => {
    // Hoodi's fork day: 1,228 of 6,538 blocks came after the fork
    const forkDay = { block_count: 6_538, no_split_block_count: 5_310, state_gas_used: 552_600_000 };
    expect(gasPerSplitBlock(forkDay, 'state_gas_used')).toBe(450_000);
    expect(gasPerSplitBlock({ block_count: 6_475, no_split_block_count: 6_475 }, 'state_gas_used')).toBeNull();
    expect(gasPerSplitBlock(undefined, 'execution_gas_used')).toBeNull();
  });
});

describe('mostBlocksEmptyOrFull', () => {
  it('tells Hoodi, where test traffic fills every other block, from mainnet', () => {
    // fct_opcode_ops_daily on 2026-12-18
    const hoodi = { p05_ops: 269, p95_ops: 4_523_030, lower_band_ops: -1_966_878, upper_band_ops: 6_556_365 };
    const mainnet = { p05_ops: 24_639, p95_ops: 267_811, lower_band_ops: -20_012, upper_band_ops: 284_187 };
    const days = (...rows: object[]): boolean =>
      mostBlocksEmptyOrFull(
        timedRows(
          rows.map((row, i) => ({ ...row, day_start_date: `2026-12-1${i}` })),
          DAY
        ),
        opcodeOpsStats
      );
    expect(days(hoodi)).toBe(true);
    expect(days(mainnet)).toBe(false);
    expect(days(hoodi, mainnet, mainnet)).toBe(false);
    expect(days()).toBe(false);
  });
});

describe('buildStateSetSeries', () => {
  it('counts only blocks with a gas split, and leaves a period before the fork empty', () => {
    const rows = timedRows(
      [
        { hour_start_date_time: 1_797_354_000, block_count: 290, no_split_block_count: 290 },
        {
          hour_start_date_time: 1_797_357_600,
          block_count: 250,
          no_split_block_count: 50,
          state_bottleneck_block_count: 30,
        },
      ],
      3_600
    );
    expect(buildStateSetSeries(rows)[0]?.data).toEqual([
      [1_797_354_000, null],
      [1_797_357_600, 15],
    ]);
  });
});

describe('splitGapWarning', () => {
  const FORK = 1_797_361_944;
  const hour = (index: number, noSplit = 0, incomplete = 0, unreconciled = 0): Record<string, number> => ({
    hour_start_date_time: 1_797_361_200 + index * 3_600,
    block_count: 280,
    no_split_block_count: noSplit,
    incomplete_split_block_count: incomplete,
    unreconciled_block_count: unreconciled,
  });

  it('stays quiet about blocks from before the fork, in its own hour too', () => {
    expect(splitGapWarning(timedRows([hour(-1, 280), hour(0, 58), hour(1)], 3_600), FORK, 'hour')).toBeNull();
  });

  it('says how many blocks after the fork lack a usable split, and why', () => {
    expect(splitGapWarning(timedRows([hour(0, 58), hour(1, 1)], 3_600), FORK, 'hour')).toEqual({
      title: "1 block in this range doesn't have a usable gas split",
      description: '1 block had no split from the tracing node. Execution and state gas may be off for those hours.',
    });
    expect(splitGapWarning(timedRows([hour(1, 1_200, 2), hour(2, 0, 0, 1)], 3_600), FORK, 'day')).toEqual({
      title: "1,203 blocks in this range don't have a usable gas split",
      description:
        '1,200 blocks had no split from the tracing node, 2 blocks had a split for only some of their transactions and ' +
        "1 block had a split whose larger side didn't match the block's gas used. Execution and state gas may be off for those days.",
    });
  });
});

describe('buildFailureSeries', () => {
  it("reads each share over the period's transactions, with nothing for one without any", () => {
    const rows = timedRows(
      [
        { day_start_date: '2026-12-14', transaction_count: 200_000, failed_count: 3_000, out_of_gas_count: 500 },
        { day_start_date: '2026-12-15', transaction_count: 0, failed_count: 0, out_of_gas_count: 0 },
      ],
      DAY
    );
    expect(buildFailureSeries(rows).map(s => s.data)).toEqual([
      [
        [dec14, 1.5],
        [dec14 + DAY, null],
      ],
      [
        [dec14, 0.25],
        [dec14 + DAY, null],
      ],
    ]);
  });
});

describe('buildWaitSeries', () => {
  it('shows waits in seconds and the share not included, and no wait for a period that included nothing', () => {
    const rows = timedRows(
      [
        {
          day_start_date: '2026-12-14',
          wait_ms_p50: 6_906,
          wait_ms_p90: 18_100,
          unincluded_count: 25,
          observed_count: 1_000,
        },
        {
          day_start_date: '2026-12-15',
          wait_ms_p50: null,
          wait_ms_p90: null,
          unincluded_count: 4,
          observed_count: 4,
        },
      ],
      DAY
    );
    expect(buildWaitSeries(rows).map(s => (s.data as [number, number | null][]).map(([, value]) => value))).toEqual([
      [6.906, null],
      [18.1, null],
      [2.5, 100],
    ]);
  });
});

describe('waitAxisMax', () => {
  it('fits the usual waits, whatever a few freak days ran to', () => {
    // 58 days at 32 s, and Sepolia's two launch days in 2024
    const days = Array.from({ length: 60 }, (_, i) => ({
      day_start_date: new Date((dec14 - i * DAY) * 1000).toISOString().slice(0, 10),
      wait_ms_p90: i < 2 ? 22_098_673 : 32_000,
    }));
    expect(waitAxisMax(timedRows(days, DAY))).toBe(40);
    expect(waitAxisMax(timedRows([], DAY))).toBeUndefined();
  });
});
