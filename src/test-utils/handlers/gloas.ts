import { delay, http, HttpResponse } from 'msw';
import type { FctBlockArrivalByNode, FctGossipsubMessageByTopicHourly, FctSlotPayloadOutcome } from '@/api';
import type { Network } from '@/hooks/useConfig/useConfig.types';

export const gloasNetwork: Network = {
  name: 'hoodi',
  display_name: 'Hoodi',
  chain_id: 560048,
  genesis_time: 1742213400,
  genesis_delay: 0,
  forks: { consensus: { gloas: { epoch: 2 } } },
};

const outcomes: FctSlotPayloadOutcome[] = Array.from({ length: 128 }, (_, slot) => ({
  slot,
  payload_outcome: slot === 32 ? 'missed' : slot === 64 ? 'empty' : slot === 96 ? 'unknown' : 'full',
  slot_start_date_time: gloasNetwork.genesis_time + slot * 12,
  ...(slot === 64 && {
    proposer_validator_index: 1234,
    is_self_build: true,
    builder_index: 0,
    ptc_validators: 427,
    payload_present_votes: 0,
  }),
  ...(slot === 65 && { builder_index: 5, is_self_build: false, ptc_validators: 0, payload_present_votes: 0 }),
}));
const arrival: FctBlockArrivalByNode = {
  block_root: '0xabc',
  meta_client_name: 'probe-1',
  source: 'gossipsub',
  block_seen_ms: 300,
  payload_seen_ms: 280,
  payload_minus_block_ms: -20,
  first_column_minus_block_ms: 15,
  payload_available_ms: null,
};
const traffic: FctGossipsubMessageByTopicHourly = {
  meta_client_name: 'probe-2',
  topic_name: 'execution_payload',
  topic_fork_digest_value: 'abcd',
  delivered_count: 8,
  duplicate_count: 4,
  rejected_count: 2,
  unique_message_count: 7,
  unique_peer_count: 3,
  delivered_bytes: 2048,
  duplicate_bytes: 1024,
  rejected_bytes: 64,
};

/** Handlers shared by the fork, epoch, slot and sentry views. */
export const gloasHandlers = {
  outcomes: http.get('*/fct_slot_payload_outcome', ({ request }) => {
    const query = new URL(request.url).searchParams;
    const start = Number(query.get('slot_start_date_time_gte'));
    const end = Number(query.get('slot_start_date_time_lt'));
    return HttpResponse.json({
      fct_slot_payload_outcome: outcomes.filter(
        row => row.slot_start_date_time! >= start && row.slot_start_date_time! < end
      ),
    });
  }),
  arrival: http.get('*/fct_block_arrival_by_node', ({ request }) => {
    const query = new URL(request.url).searchParams;
    return HttpResponse.json({
      fct_block_arrival_by_node:
        !query.has('block_root_eq') && query.get('slot_start_date_time_eq') === '1234'
          ? [
              arrival,
              { ...arrival, block_root: '0xdef', payload_minus_block_ms: 42, first_column_minus_block_ms: null },
            ]
          : [],
    });
  }),
  traffic: http.get('*/fct_gossipsub_message_by_topic_hourly', ({ request }) => {
    const query = new URL(request.url).searchParams;
    const closed =
      query.get('hour_start_date_time_eq') === '1790420400' && query.get('updated_date_time_gte') === '1790424000';
    return HttpResponse.json({
      fct_gossipsub_message_by_topic_hourly: closed
        ? [
            { ...traffic, updated_date_time: 1790424010, duplicate_bytes: 4096 },
            { ...traffic, updated_date_time: 1790424020 },
            { ...traffic, updated_date_time: 1790424010, topic_fork_digest_value: 'ef01', duplicate_bytes: 2048 },
          ]
        : [],
    });
  }),
  failure: http.get('*/fct_*', () => new HttpResponse(null, { status: 500 })),
  empty: http.get('*/fct_*', () => HttpResponse.json({})),
  pending: http.get('*/fct_*', async () => {
    await delay('infinite');
  }),
};
