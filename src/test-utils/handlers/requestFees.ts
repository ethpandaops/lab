import { delay, http, HttpResponse, type HttpHandler } from 'msw';

import type {
  FctExecutionRequestQueueByBlock,
  FctExecutionRequestQueueDaily,
  FctExecutionRequestQueueHourly,
} from '@/api/types.gen';
import { NOW_MS } from '@/test-utils/time';

import { boundsFixture } from './bounds';
import { stakingNetwork } from './staking';

/** Mainnet, where the requests are collected */
export const requestFeesNetwork = stakingNetwork;

const byBlock = '*/fct_execution_request_queue_by_block';
const NOW = NOW_MS / 1000;
const NEWEST = 25_950_000;
const CONTRACTS = [
  ['withdrawal', 2],
  ['consolidation', 1],
] as const;

/**
 * Both contracts up to a block `age` seconds old, each with its [excess, requests waiting] there. What they hold came
 * in at once, `blocksAgo` before it. Once it is worked off again, `bursts` is the excess right after.
 */
const state = (
  exits: [number, number],
  consolidations: [number, number],
  { age = 9, blocksAgo = 0, bursts }: { age?: number; blocksAgo?: number; bursts?: [number, number] } = {}
): HttpHandler =>
  http.get(byBlock, ({ request }) => {
    const query = new URL(request.url).searchParams;
    const first = Number(query.get('block_number_eq'));
    const rows = CONTRACTS.flatMap(([contract, target]): FctExecutionRequestQueueByBlock[] => {
      const [excess, waiting] = contract === 'withdrawal' ? exits : consolidations;
      const row = (block: number, held: number, requests: number): FctExecutionRequestQueueByBlock => ({
        contract,
        block_number: block,
        block_date_time: NOW - age - (NEWEST - block) * 12,
        request_count: requests,
        excess: held,
        queue_length: waiting,
        updated_date_time: NOW,
      });
      if (first) return [row(first, 0, 0)];
      const burst = bursts?.[contract === 'withdrawal' ? 0 : 1] ?? (excess && excess + blocksAgo * target);
      if (query.get('request_count_gt')) return burst ? [row(NEWEST - blocksAgo, burst, burst + target)] : [];
      // A block above the newest one that an earlier run wrote, before it was reorged out
      return [{ ...row(NEWEST + 1, 5000, 5000), updated_date_time: NOW - 30 }, row(NEWEST, excess, 0)];
    });
    return HttpResponse.json({ fct_execution_request_queue_by_block: rows });
  });

/** An ordinary excess, with a burst now and then */
const highest = (i: number): number => (i % 41 === 7 ? 1100 : i % 13 === 4 ? 690 : 120 + ((i * 37) % 200));

export const requestFeesHandlers = {
  quiet: state([0, 0], [0, 0]),
  /** Just after 2,000 exits and 1,780 consolidations sent at once */
  spike: state([1998, 1984], [1779, 1778]),
  /** Later that day: exits are normal again, consolidations not yet */
  easing: state([400, 0], [627, 3], { blocksAgo: 800 }),
  /** Nearly 24 hours after the same burst, which is about to leave the graph */
  leaving: state([0, 0], [0, 0], { blocksAgo: 7000, bursts: [1998, 1779] }),
  /** Out of reach for most, but not more ETH than exists: consolidations peaked at 950 */
  high: state([0, 0], [850, 700], { blocksAgo: 100 }),
  stale: state([700, 40], [0, 0], { age: 1500 }),
  empty: http.get(byBlock, () => HttpResponse.json({ fct_execution_request_queue_by_block: [] })),
  pending: http.get(byBlock, async () => {
    await delay('infinite');
    return HttpResponse.json({});
  }),
  failure: http.get(byBlock, () => HttpResponse.json({ message: 'unavailable' }, { status: 500 })),
  /** 29 days of hours */
  hourly: http.get('*/fct_execution_request_queue_hourly', () => {
    const rows = CONTRACTS.flatMap(([contract]) =>
      Array.from({ length: 29 * 24 }, (_, i): FctExecutionRequestQueueHourly => {
        const max_excess = contract === 'consolidation' ? highest(Math.floor(i / 6)) : i === 100 ? 1998 : 0;
        return {
          contract,
          hour_start_date_time: NOW - i * 3600,
          max_excess,
          expensive_seconds: max_excess > 587 ? 1200 : 0,
          updated_date_time: NOW - 60,
        };
      })
    );
    return HttpResponse.json({ fct_execution_request_queue_hourly: rows });
  }),
  /** Since 7 May 2025 */
  daily: http.get('*/fct_execution_request_queue_daily', () => {
    const today = Math.floor(NOW / 86_400);
    const rows = CONTRACTS.flatMap(([contract]) =>
      Array.from({ length: today - Date.UTC(2025, 4, 7) / 86_400_000 + 1 }, (_, i): FctExecutionRequestQueueDaily => {
        const max_excess = contract === 'consolidation' ? highest(i) : i % 90 === 20 ? 720 : 0;
        return {
          contract,
          day_start_date: new Date((today - i) * 86_400_000).toISOString().slice(0, 10),
          max_excess,
          expensive_seconds: max_excess > 587 ? 3600 : 0,
          updated_date_time: NOW - 60,
        };
      })
    );
    return HttpResponse.json({ fct_execution_request_queue_daily: rows });
  }),
  /** The bounds of a network that collects the requests */
  bounds: http.get('*/api/v1/:network/bounds', () =>
    HttpResponse.json({ ...boundsFixture, int_execution_request_by_block: { min: 22_431_084, max: NEWEST - 150 } })
  ),
};
