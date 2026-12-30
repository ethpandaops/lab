import { delay, http, HttpResponse } from 'msw';
import type { FctBlockGraffitiClientVersionHourly, FctPeerCountByClClientDaily } from '@/api/types.gen';
import type { Network } from '@/hooks/useConfig/useConfig.types';
import { BASE_URL, PATH_PREFIX } from '@/utils/api-config';

/** Mainnet, the one network with a required release */
export const requiredReleasesNetwork: Network = {
  name: 'mainnet',
  display_name: 'Mainnet',
  chain_id: 1,
  genesis_time: 1606824023,
  genesis_delay: 604800,
  forks: { consensus: {} },
};

/** An activation in the past, so what it covers ends before it whatever the clock says: 2026-01-01 00:27:35 UTC */
export const REQUIRED_RELEASE_ACTIVATES_AT = 1767227255;
/** The last whole hour before it, which also starts its day */
const WINDOW_END = 1767225600;
const LAST_DAY = '2025-12-31';

const BLOCKS = 'fct_block_graffiti_client_version_hourly';
const NODES = 'fct_peer_count_by_cl_client_daily';
/** The app puts the network in the path, which unit tests leave out */
const blocksUrl = `*/${BLOCKS}`;
const nodesUrl = `*/${NODES}`;

const block = (
  client: string,
  version: string,
  release_status: string,
  block_count: number
): FctBlockGraffitiClientVersionHourly => ({
  updated_date_time: WINDOW_END,
  hour_start_date_time: WINDOW_END - 3600,
  layer: 'consensus',
  client,
  version,
  commit_prefix: '',
  release_status,
  block_count,
});

const node = (
  client: string,
  version: string,
  release_status: string,
  custody_5_8_peer_count: number
): FctPeerCountByClClientDaily => ({
  updated_date_time: WINDOW_END,
  day_start_date: LAST_DAY,
  client,
  version,
  release_status,
  peer_count: custody_5_8_peer_count,
  custody_4_peer_count: 0,
  custody_5_8_peer_count,
  custody_9_127_peer_count: 0,
  custody_128_peer_count: 0,
  custody_known_peer_count: custody_5_8_peer_count,
});

/** 12.6% updated, 44.9% not and 42.5% that names no client */
const blocks = [
  block('lighthouse', 'v9.0.0', 'commit_match', 126),
  block('prysm', 'v7.4.0', 'commit_match', 409),
  block('nimbus', 'v26.10.2', 'commit_match', 40),
  block('unknown', '', 'none', 425),
];
/** Half of Lighthouse's nodes updated, none of Prysm's, and Nimbus hiding its version: 11.0%, 82.1% and 7.0% */
const nodes = [
  node('lighthouse', 'v9.0.0', 'commit_match', 50),
  node('lighthouse', 'v8.3.3', 'commit_match', 50),
  node('prysm', 'v7.4.0', 'commit_match', 30),
  node('nimbus', '', 'none', 20),
];

/** MSW handlers for how much stake runs a required release, one per state a test or story needs */
export const requiredReleasesHandlers = {
  bounds: http.get(`${BASE_URL}${PATH_PREFIX}/:network/bounds`, () =>
    HttpResponse.json({
      [BLOCKS]: { min: 0, max: WINDOW_END + 3600 },
      [NODES]: { min: 0, max: WINDOW_END + 3600 },
    })
  ),
  blocks: http.get(blocksUrl, ({ request }) => {
    const last = new URL(request.url).searchParams.get('hour_start_date_time_lt') === String(WINDOW_END);
    return HttpResponse.json({ [BLOCKS]: last ? blocks : [] });
  }),
  noBlocks: http.get(blocksUrl, () => HttpResponse.json({ [BLOCKS]: [] })),
  blocksPending: http.get(blocksUrl, () => delay('infinite')),
  blocksFailure: http.get(blocksUrl, () => HttpResponse.json({ message: 'down' }, { status: 500 })),
  nodes: http.get(nodesUrl, () => HttpResponse.json({ [NODES]: nodes })),
  nodesFailure: http.get(nodesUrl, () => HttpResponse.json({ message: 'down' }, { status: 500 })),
};
