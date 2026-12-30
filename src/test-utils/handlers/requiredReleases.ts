import { delay, http, HttpResponse, type HttpHandler } from 'msw';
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

/** The day the fixture's trend starts, in place of the release's own */
export const REQUIRED_RELEASE_SINCE = '2025-12-30';
const HOUR = 3600;
const DAY = 24 * HOUR;
/** The start of the activation day: 2026-01-01 00:00 UTC */
const MIDNIGHT = 1767225600;
/** An activation in the past, partway through a day and an hour, so the fixture's hours and days end before it: 06:27:35 */
export const REQUIRED_RELEASE_ACTIVATES_AT = MIDNIGHT + 6 * HOUR + 27 * 60 + 35;

const BLOCKS = 'fct_block_graffiti_client_version_hourly';
const NODES = 'fct_peer_count_by_cl_client_daily';
const OPERATORS = 'fct_block_graffiti_client_version_by_entity_hourly';
const OPERATOR_STAKE = 'fct_validator_stake_by_entity_daily';
const VALIDATORS = 'fct_validator_count_by_credential_type_daily';
const LABELS = 'dim_validator_label';
/** The app puts the network in the path, which unit tests leave out */
const blocksUrl = `*/${BLOCKS}`;
const nodesUrl = `*/${NODES}`;

const block = (
  hour_start_date_time: number,
  client: string,
  version: string,
  release_status: string,
  block_count: number
): FctBlockGraffitiClientVersionHourly => ({
  updated_date_time: MIDNIGHT,
  hour_start_date_time,
  layer: 'consensus',
  client,
  version,
  commit_prefix: '',
  release_status,
  block_count,
});

const node = (
  day_start_date: string,
  client: string,
  version: string,
  release_status: string,
  custody_5_8_peer_count: number
): FctPeerCountByClClientDaily => ({
  updated_date_time: MIDNIGHT,
  day_start_date,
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

/**
 * In the 12 hours to 06:00, 226 of 1,100 blocks are updated, 449 not and 425 name no client: 20.5%, 40.8% and 38.6%.
 * The hour before them holds 50 more updated and 100 that name no client. A day earlier none were updated.
 */
const blocks = [
  block(MIDNIGHT - DAY - 6 * HOUR, 'prysm', 'v7.4.0', 'commit_match', 1000),
  block(MIDNIGHT - 7 * HOUR, 'lighthouse', 'v9.0.0', 'commit_match', 50),
  block(MIDNIGHT - 7 * HOUR, 'unknown', '', 'none', 100),
  block(MIDNIGHT - 6 * HOUR, 'lighthouse', 'v9.0.0', 'commit_match', 126),
  block(MIDNIGHT - 6 * HOUR, 'prysm', 'v7.4.0', 'commit_match', 409),
  block(MIDNIGHT - 6 * HOUR, 'nimbus', 'v26.10.2', 'commit_match', 40),
  block(MIDNIGHT - 6 * HOUR, 'unknown', '', 'none', 425),
  block(MIDNIGHT + 5 * HOUR, 'lighthouse', 'v9.0.0', 'commit_match', 100),
  block(MIDNIGHT + 6 * HOUR, 'lighthouse', 'v9.0.0', 'commit_match', 9000),
];
/** 520 of 1,000 blocks updated */
const mostlyUpdated = [
  block(MIDNIGHT, 'lighthouse', 'v9.0.0', 'commit_match', 520),
  block(MIDNIGHT, 'prysm', 'v7.4.0', 'commit_match', 480),
];
/**
 * On the last whole day half of Lighthouse's nodes are updated, none of Prysm's, and Nimbus hides its version. Of the
 * 625 blocks that name a client that day: 14.1%, 79.5% and 6.4%. The activation day, which is partial, is all updated.
 */
const nodes = [
  node('2025-12-29', 'prysm', 'v7.4.0', 'commit_match', 30),
  node('2025-12-30', 'prysm', 'v7.4.0', 'commit_match', 30),
  node('2025-12-31', 'lighthouse', 'v9.0.0', 'commit_match', 50),
  node('2025-12-31', 'lighthouse', 'v8.3.3', 'commit_match', 50),
  node('2025-12-31', 'prysm', 'v7.4.0', 'commit_match', 30),
  node('2025-12-31', 'nimbus', '', 'none', 20),
  node('2026-01-01', 'lighthouse', 'v9.0.0', 'commit_match', 80),
];

/**
 * Who made the blocks of the 12 hours to 06:00. Binance has half of stake and has updated, Coinbase a third and hasn't
 * for the 40 blocks that tell, and Figment names a version in 2 of its 100 blocks.
 */
const operatorBlocks = (
  [
    ['binance', 'lighthouse', 'v9.0.0', 'commit_match', 126, -6],
    ['binance', 'lighthouse', 'v9.0.0', 'commit_match', 100, 5],
    ['coinbase', 'nimbus', 'v26.10.2', 'commit_match', 40, -6],
    ['coinbase', 'unknown', '', 'none', 160, -6],
    ['figment', 'prysm', 'v7.4.0', 'commit_match', 2, -6],
    ['figment', 'unknown', '', 'none', 98, -6],
    ['unknown', 'prysm', 'v7.4.0', 'commit_match', 407, -6],
    ['unknown', 'unknown', '', 'none', 167, -6],
  ] as const
).map(([operator_organisation, client, version, status, count, hour]) => ({
  ...block(MIDNIGHT + hour * HOUR, client, version, status, count),
  entity: operator_organisation,
  organisation: operator_organisation,
  operator_organisation,
}));
const operatorStake = Object.entries({ binance: 50, coinbase: 33, figment: 10, unknown: 7 }).map(
  ([operator_organisation, share]) => ({
    day_start_date: '2026-01-01',
    organisation: operator_organisation,
    operator_organisation,
    active_validator_count: share,
    active_effective_balance: share * 32e9,
  })
);

const blocksHandler = (rows: FctBlockGraffitiClientVersionHourly[]): HttpHandler =>
  http.get(blocksUrl, ({ request }) => {
    const query = new URL(request.url).searchParams;
    const from = Number(query.get('hour_start_date_time_gte'));
    const to = Number(query.get('hour_start_date_time_lt'));
    return HttpResponse.json({
      [BLOCKS]: rows.filter(({ hour_start_date_time: hour = 0 }) => hour >= from && hour < to),
    });
  });

/** The same 300 blocks every hour, 57% of which can be checked: enough to project the updated share from */
const steadyBlocks = http.get(blocksUrl, ({ request }) => {
  const query = new URL(request.url).searchParams;
  const from = Number(query.get('hour_start_date_time_gte'));
  const hours = (Number(query.get('hour_start_date_time_lt')) - from) / HOUR;
  return HttpResponse.json({
    [BLOCKS]: Array.from({ length: hours }, (_, i) => from + i * HOUR).flatMap(time => [
      block(time, 'lighthouse', 'v9.0.0', 'commit_match', 40),
      block(time, 'lighthouse', 'v8.3.3', 'commit_match', 40),
      block(time, 'prysm', 'v7.4.0', 'commit_match', 60),
      block(time, 'teku', '26.12.1', 'commit_match', 20),
      block(time, 'nimbus', 'v26.10.2', 'commit_match', 11),
      block(time, 'unknown', '', 'none', 129),
    ]),
  });
});

/** MSW handlers for how much stake runs a required release, one per state a test or story needs */
export const requiredReleasesHandlers = {
  bounds: http.get(`${BASE_URL}${PATH_PREFIX}/:network/bounds`, () =>
    HttpResponse.json({
      [BLOCKS]: { min: 0, max: MIDNIGHT + DAY },
      [NODES]: { min: 0, max: MIDNIGHT + DAY },
      [OPERATORS]: { min: 0, max: MIDNIGHT + DAY },
    })
  ),
  blocks: blocksHandler(blocks),
  mostlyUpdated: blocksHandler(mostlyUpdated),
  steadyBlocks,
  noBlocks: blocksHandler([]),
  blocksPending: http.get(blocksUrl, () => delay('infinite')),
  blocksFailure: http.get(blocksUrl, () => HttpResponse.json({ message: 'down' }, { status: 500 })),
  nodes: http.get(nodesUrl, ({ request }) => {
    const days = new URL(request.url).searchParams.get('day_start_date_in_values')?.split(',') ?? [];
    return HttpResponse.json({ [NODES]: nodes.filter(({ day_start_date: day = '' }) => days.includes(day)) });
  }),
  operators: http.get(`*/${OPERATORS}`, () => HttpResponse.json({ [OPERATORS]: operatorBlocks })),
  operatorsFailure: http.get(`*/${OPERATORS}`, () => HttpResponse.json({ message: 'down' }, { status: 500 })),
  operatorStakeDay: http.get(`*/${VALIDATORS}`, () =>
    HttpResponse.json({ [VALIDATORS]: [{ day_start_date: '2026-01-01' }] })
  ),
  operatorStake: http.get(`*/${OPERATOR_STAKE}`, () => HttpResponse.json({ [OPERATOR_STAKE]: operatorStake })),
  operatorStakeFailure: http.get(`*/${OPERATOR_STAKE}`, () => HttpResponse.json({ message: 'down' }, { status: 500 })),
  operatorNames: http.get(`*/${LABELS}`, () =>
    HttpResponse.json({
      [LABELS]: [
        ['binance', 'Binance'],
        ['coinbase', 'Coinbase'],
        ['figment', 'Figment'],
      ].map(([label, display_name]) => ({ role: 'operator_organisation', label, display_name })),
    })
  ),
  nodesFailure: http.get(nodesUrl, () => HttpResponse.json({ message: 'down' }, { status: 500 })),
};
