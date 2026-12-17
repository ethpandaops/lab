import { describe, expect, it } from 'vitest';

import type { FctStakingProtocolFlowDaily, FctStakingProtocolWithdrawalQueueDaily } from '@/api/types.gen';
import { STAKING_PROTOCOLS } from '@/pages/ethereum/staking/constants';
import { NOW_MS } from '@/test-utils/time';
import { completeUtcDays, currentUtcDate } from '@/utils/time';

import {
  covers,
  getStatsGridClass,
  flowDays,
  queueDays,
  rangeFilter,
  recentNetFlow,
  summarize,
  trailingNetFlow,
  weiToEth,
} from './staking';

const lido = STAKING_PROTOCOLS.find(p => p.id === 'lido')!;
const cbeth = STAKING_PROTOCOLS.find(p => p.id === 'cbeth')!;
const completeBounds = {
  fct_lido_oracle_report: { min: 17_000_000, max: 26_000_000 },
  int_lido_deposit: { min: 11_000_000, max: 26_000_000 },
  int_lido_withdrawal_queue_event: { min: 17_260_000, max: 26_000_000 },
  int_cbeth_exchange_rate: { min: 14_000_000, max: 26_000_000 },
};

describe('weiToEth', () => {
  it('converts amounts past 2^53 wei and negative flows without losing ETH', () => {
    expect(weiToEth('337148123456789012345678')).toBe(337148.123456);
    expect(weiToEth('-56000000000000000000')).toBe(-56);
    expect(weiToEth(null)).toBe(0);
  });
});

describe('covers', () => {
  it('needs mainnet and every source reaching its start block', () => {
    expect(covers(completeBounds, lido.flowSources, 'mainnet', NOW_MS)).toBe(true);
    expect(covers(completeBounds, lido.flowSources, 'hoodi', NOW_MS)).toBe(false);
    expect(
      covers({ ...completeBounds, int_lido_deposit: { min: 11_480_001, max: 1 } }, lido.flowSources, 'mainnet', NOW_MS)
    ).toBe(false);
    const { int_lido_withdrawal_queue_event: _, ...missing } = completeBounds;
    expect(covers(missing, lido.flowSources, 'mainnet', NOW_MS)).toBe(false);
  });

  it('needs every block-numbered source within a day of the latest block any table has reached', () => {
    const head = { ...completeBounds, fct_block_example: { min: 0, max: 26_007_200 } };
    expect(covers(head, lido.flowSources, 'mainnet', NOW_MS)).toBe(true);
    expect(
      covers({ ...head, fct_block_example: { min: 0, max: 26_007_201 } }, lido.flowSources, 'mainnet', NOW_MS)
    ).toBe(false);
    expect(
      covers(
        { ...head, fct_validator_event: { min: 1_606_824_023, max: 1_797_000_000 } },
        lido.flowSources,
        'mainnet',
        NOW_MS
      )
    ).toBe(true);
  });

  it('needs every timed source within a day of now', () => {
    const genesis: Array<[string, number]> = [['fct_validator_event', 1_606_824_023]];
    const now = NOW_MS / 1000;
    const recent = { fct_validator_event: { min: 1_606_824_023, max: now - 3_600 } };
    expect(covers(recent, genesis, 'mainnet', NOW_MS)).toBe(true);
    expect(covers({ fct_validator_event: { min: 1_606_824_023, max: now - 90_000 } }, genesis, 'mainnet', NOW_MS)).toBe(
      false
    );
  });
});

describe('queueDays', () => {
  it("adds a protocol's queues per day and keeps the oldest open request across them", () => {
    const row = (queue: string, open: string, oldest: number | null): FctStakingProtocolWithdrawalQueueDaily => ({
      day_start_date: '2026-12-15',
      protocol: 'etherfi',
      queue,
      token: 'eeth',
      requests: 2,
      open_requests: 3,
      open_amount_wei: open,
      oldest_open_request_date_time: oldest,
    });
    const days = queueDays(
      [
        row('withdraw_request_nft', '5000000000000000000', 2_000),
        row('priority_queue', '1500000000000000000', 1_000),
        { ...row('withdrawal_queue', '9000000000000000000', 10), protocol: 'lido' },
      ],
      'etherfi'
    );
    expect(days).toEqual([
      expect.objectContaining({ day: '2026-12-15', requests: 4, openRequests: 6, openAmount: 6.5, oldestOpen: 1_000 }),
    ]);
  });
});

describe('recentNetFlow', () => {
  const end = (day: string): number => Date.parse(`${day}T00:00:00Z`) / 1000 + 86_400;
  const row = (day: string, net: string, updated = end(day)): FctStakingProtocolFlowDaily => ({
    day_start_date: day,
    protocol: 'lido',
    net_flow_wei: net,
    updated_date_time: updated,
  });
  const days = completeUtcDays(31, NOW_MS);
  const window = days.slice(1).map(day => row(day, '-1000000000000000000'));
  const today = row(currentUtcDate(NOW_MS), '500000000000000000000', NOW_MS / 1000);

  it('sums the last 30 complete days and leaves out today', () => {
    expect(recentNetFlow(flowDays([...window, today], 'lido'), NOW_MS)).toBe(-30);
  });

  it("moves back a day while yesterday's row was last rebuilt before midnight", () => {
    const yesterday = days.at(-1)!;
    const partial = row(yesterday, '-90000000000000000000', end(yesterday) - 60);
    const earlier = row(days[0]!, '-2000000000000000000');
    expect(recentNetFlow(flowDays([earlier, ...window.slice(0, -1), partial], 'lido'), NOW_MS)).toBe(-31);
  });

  it("reads the day before the 30d range, so the net flow survives yesterday's rebuild", () => {
    const filter = rangeFilter('30d', NOW_MS);
    const listed = 'day_start_date_in_values' in filter ? filter.day_start_date_in_values.split(',') : [];
    expect(listed).toContain(days[0]);
    expect(listed).toContain(currentUtcDate(NOW_MS));
  });

  it('is unknown when a day of the window is missing', () => {
    expect(recentNetFlow(flowDays([...window.slice(0, 10), ...window.slice(11)], 'lido'), NOW_MS)).toBeNull();
  });
});

describe('summarize', () => {
  const data = {
    rates: [
      { day_start_date: '2026-12-14', protocol: 'cbeth', token: 'cbeth', share_rate: 1.1466 },
      { day_start_date: '2026-12-15', protocol: 'cbeth', token: 'cbeth', share_rate: 1.1467 },
    ],
    flows: [],
    queues: [],
  };

  it('takes the latest rate and gives a protocol without a queue none', () => {
    const summary = summarize(cbeth, data, { rates: 'ready', flows: 'none' }, NOW_MS);
    expect(summary.rate?.share_rate).toBe(1.1467);
    expect(summary.queue).toBeNull();
    expect(summary.flows).toBe('none');
  });

  it('holds back the rate while its gate is indexing', () => {
    expect(summarize(cbeth, data, { rates: 'indexing', flows: 'none' }, NOW_MS).rate).toBeNull();
  });
});

describe('trailingNetFlow', () => {
  const day = (n: number): string => `2026-11-${String(n).padStart(2, '0')}`;
  const flow = (n: number): { day: string; deposited: number; paidOut: number; net: number; complete: boolean } => ({
    day: day(n),
    deposited: 0,
    paidOut: 0,
    net: n,
    complete: true,
  });

  it('sums each day with the six before it, and leaves days without a full week empty', () => {
    const sums = trailingNetFlow([1, 2, 3, 4, 5, 6, 7, 8].map(flow)).map(d => d.net);
    expect(sums).toEqual([null, null, null, null, null, null, 28, 35]);
  });

  it('starts over after a missing day', () => {
    const sums = trailingNetFlow([1, 2, 3, 4, 5, 6, 8, 9, 10, 11, 12, 13, 14].map(flow)).map(d => d.net);
    expect(sums.at(-2)).toBeNull();
    expect(sums.at(-1)).toBe(8 + 9 + 10 + 11 + 12 + 13 + 14);
  });
});

describe('getStatsGridClass', () => {
  it('fills every row at phone and desktop widths, spanning the last cell where a row would be short', () => {
    expect(getStatsGridClass(3)).toBe('grid grid-cols-1 sm:grid-cols-3');
    expect(getStatsGridClass(4)).toBe('grid grid-cols-2 md:grid-cols-4');
    expect(getStatsGridClass(7)).toContain('*:last:col-span-2');
    expect(getStatsGridClass(5)).toContain('xl:grid-cols-5');
  });
});
