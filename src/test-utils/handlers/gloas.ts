import { delay, http, HttpResponse } from 'msw';
import type { FctBlockArrivalByNode, FctGossipsubMessageByNodeByTopicHourly, FctSlotPayloadOutcome } from '@/api';
import type { Bounds } from '@/hooks/useBounds';
import type { Network } from '@/hooks/useConfig/useConfig.types';
import { BASE_URL, PATH_PREFIX } from '@/utils/api-config';

/** A network that activates Gloas at epoch 2, slot 64 */
export const gloasNetwork: Network = {
  name: 'hoodi',
  display_name: 'Hoodi',
  chain_id: 560048,
  genesis_time: 1742213400,
  genesis_delay: 0,
  forks: { consensus: { gloas: { epoch: 2 } } },
};

const boundsUrl = `${BASE_URL}${PATH_PREFIX}/:network/bounds`;
const slotTime = (slot: number): number => gloasNetwork.genesis_time + slot * 12;

/** The hour the gossip fixture covers, and when the table closed it */
const GOSSIP_HOUR = 1790420400;

/** Every Gloas table from slot 0; the outcome table reaches slot 112, the arrival table slot 1000 */
const gloasBoundsFixture: Bounds = {
  fct_slot_payload_outcome: { min: slotTime(0), max: slotTime(112) },
  fct_block_arrival_by_node: { min: slotTime(0), max: slotTime(1000) },
  fct_gossipsub_message_by_node_by_topic_hourly: { min: GOSSIP_HOUR - 86_400, max: GOSSIP_HOUR + 3600 },
};

/**
 * Slots 0 to 111. Slot 32 missed, 64 empty and self-built, 96 unknown, the rest full. Slot 65 carries an older version
 * that said missed, listed after the newer one.
 */
const outcomesFixture: FctSlotPayloadOutcome[] = [
  ...Array.from(
    { length: 112 },
    (_, slot): FctSlotPayloadOutcome => ({
      slot,
      slot_start_date_time: slotTime(slot),
      updated_date_time: slotTime(slot) + 1200,
      payload_outcome: slot === 32 ? 'missed' : slot === 64 ? 'empty' : slot === 96 ? 'unknown' : 'full',
      ...(slot === 64 && {
        proposer_validator_index: 1234,
        is_self_build: true,
        builder_index: 0,
        ptc_validators: 427,
        payload_present_votes: 0,
        blob_data_available_votes: 400,
      }),
      ...(slot === 65 && { builder_index: 5, is_self_build: false, ptc_validators: 0, payload_present_votes: 0 }),
    })
  ),
  { slot: 65, slot_start_date_time: slotTime(65), updated_date_time: slotTime(65) + 60, payload_outcome: 'missed' },
];

const arrival: FctBlockArrivalByNode = {
  block_root: '0xabcdef0123456789',
  meta_client_name: 'probe-1',
  source: 'gossipsub',
  block_seen_ms: 300,
  payload_seen_ms: 280,
  payload_minus_block_ms: -20,
  first_column_minus_block_ms: 15,
  column_count: 8,
  payload_available_ms: null,
};

/** Two roots for slot 100: the canonical one, then a competing one seen later by the same observer */
const arrivalsFixture: FctBlockArrivalByNode[] = [
  arrival,
  {
    ...arrival,
    block_root: '0x9876543210fedcba',
    block_seen_ms: 900,
    payload_minus_block_ms: 42,
    first_column_minus_block_ms: null,
  },
];

const traffic: FctGossipsubMessageByNodeByTopicHourly = {
  hour_start_date_time: GOSSIP_HOUR,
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

/**
 * One key recounted twice, newest last on the first page, so keeping the newest and keeping the last seen differ only
 * by `updated_date_time`. A second page holds a topic on another fork digest with no rejected bytes.
 */
const trafficPages: FctGossipsubMessageByNodeByTopicHourly[][] = [
  [
    { ...traffic, updated_date_time: GOSSIP_HOUR + 3620 },
    { ...traffic, updated_date_time: GOSSIP_HOUR + 3610, duplicate_bytes: 4096 },
  ],
  [
    {
      ...traffic,
      updated_date_time: GOSSIP_HOUR + 3610,
      topic_name: 'beacon_block',
      topic_fork_digest_value: 'ef01',
      duplicate_bytes: 2048,
      rejected_bytes: undefined,
    },
  ],
];

const inWindow = (request: Request): ((row: FctSlotPayloadOutcome) => boolean) => {
  const query = new URL(request.url).searchParams;
  const start = Number(query.get('slot_start_date_time_gte'));
  const end = Number(query.get('slot_start_date_time_lt'));
  return row => (row.slot_start_date_time ?? 0) >= start && (row.slot_start_date_time ?? 0) < end;
};

/** Handlers shared by the fork, epoch, slot and sentry views. */
export const gloasHandlers = {
  bounds: http.get(boundsUrl, () => HttpResponse.json(gloasBoundsFixture)),
  /** The outcome table has advanced to slot 128 */
  boundsAdvanced: http.get(boundsUrl, () =>
    HttpResponse.json({ ...gloasBoundsFixture, fct_slot_payload_outcome: { min: slotTime(0), max: slotTime(128) } })
  ),
  /** The outcome table starts after the fork, still backfilling towards it */
  boundsAfterFork: http.get(boundsUrl, () =>
    HttpResponse.json({ ...gloasBoundsFixture, fct_slot_payload_outcome: { min: slotTime(96), max: slotTime(112) } })
  ),
  noTables: http.get(boundsUrl, () => HttpResponse.json({})),
  outcomes: http.get('*/fct_slot_payload_outcome', ({ request }) =>
    HttpResponse.json({ fct_slot_payload_outcome: outcomesFixture.filter(inWindow(request)) })
  ),
  arrivals: http.get('*/fct_block_arrival_by_node', ({ request }) => {
    const query = new URL(request.url).searchParams;
    return HttpResponse.json({
      fct_block_arrival_by_node: query.get('slot_start_date_time_eq') === String(slotTime(100)) ? arrivalsFixture : [],
    });
  }),
  traffic: http.get('*/fct_gossipsub_message_by_node_by_topic_hourly', ({ request }) => {
    const query = new URL(request.url).searchParams;
    const closed =
      query.get('hour_start_date_time_eq') === String(GOSSIP_HOUR) &&
      query.get('updated_date_time_gte') === String(GOSSIP_HOUR + 3600);
    if (!closed) return HttpResponse.json({ fct_gossipsub_message_by_node_by_topic_hourly: [] });
    const page = query.get('page_token') === 'page-2' ? 1 : 0;
    return HttpResponse.json({
      fct_gossipsub_message_by_node_by_topic_hourly: trafficPages[page],
      next_page_token: page === 0 ? 'page-2' : '',
    });
  }),
  failure: http.get('*/fct_*', () => new HttpResponse(null, { status: 500 })),
  empty: http.get('*/fct_*', () => HttpResponse.json({})),
  pending: http.get('*/fct_*', async () => {
    await delay('infinite');
  }),
};
