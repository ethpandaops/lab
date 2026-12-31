import { delay, http, HttpResponse, type HttpHandler } from 'msw';

import type { FctExecutionRequestQueueHead } from '@/api/types.gen';
import { NOW_MS } from '@/test-utils/time';

import { boundsFixture } from './bounds';
import { stakingNetwork } from './staking';

/** Mainnet, where the requests are collected */
export const requestFeesNetwork = stakingNetwork;

const url = '*/fct_execution_request_queue_head';

/** Both contracts after a block `age` seconds old, each with its [excess, requests waiting] */
const state = (exits: [number, number], consolidations: [number, number], age = 9): HttpHandler => {
  const block = { block_number: 25_950_000, block_date_time: NOW_MS / 1000 - age, updated_date_time: NOW_MS / 1000 };
  const rows: FctExecutionRequestQueueHead[] = [
    { ...block, contract: 'consolidation', excess: consolidations[0], queue_length: consolidations[1] },
    { ...block, contract: 'withdrawal', excess: exits[0], queue_length: exits[1] },
  ];
  return http.get(url, () => HttpResponse.json({ fct_execution_request_queue_head: rows }));
};

export const requestFeesHandlers = {
  quiet: state([0, 0], [0, 0]),
  /** Just after 2,000 exits and 1,780 consolidations sent at once */
  spike: state([1998, 1984], [1779, 1778]),
  /** Later that day: exits are normal again, consolidations not yet */
  easing: state([400, 0], [627, 3]),
  stale: state([700, 40], [0, 0], 1500),
  empty: http.get(url, () => HttpResponse.json({ fct_execution_request_queue_head: [] })),
  pending: http.get(url, async () => {
    await delay('infinite');
    return HttpResponse.json({});
  }),
  failure: http.get(url, () => HttpResponse.json({ message: 'unavailable' }, { status: 500 })),
  /** The bounds of a network that collects the requests */
  bounds: http.get('*/api/v1/:network/bounds', () =>
    HttpResponse.json({ ...boundsFixture, int_execution_request_by_block: { min: 25_850_000, max: 25_949_850 } })
  ),
};
