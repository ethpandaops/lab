import { http, HttpResponse, type HttpHandler, type JsonBodyType } from 'msw';
import type { Network } from '@/hooks/useConfig/useConfig.types';

const DAY = 86_400;
const at = (time: string): number => Date.parse(time) / 1000;
const dayOf = (seconds: number): string => new Date(seconds * 1000).toISOString().slice(0, 10);

/** Glamsterdam agreed, and targets for the two forks after it: 10 and 20 days from `NOW_MS`, or 40 and 50 */
export const blsValidatorsNetwork: Network = {
  name: 'mainnet',
  display_name: 'Mainnet',
  chain_id: 1,
  genesis_time: 1606824023,
  genesis_delay: 604800,
  forks: { consensus: {} },
  planned_forks: [
    { name: 'gloas', timestamp: at('2026-10-05T14:40:23Z'), confirmed: true },
    {
      name: 'heze',
      timestamp: at('2026-10-06T00:00:00Z'),
      confirmed: false,
      alternatives: [at('2026-11-05T00:00:00Z')],
    },
    {
      name: 'izar',
      timestamp: at('2026-10-16T00:00:00Z'),
      confirmed: false,
      alternatives: [at('2026-11-15T00:00:00Z')],
    },
  ],
};

/** The last day the fixture has, in progress at `NOW_MS` */
const TODAY = at('2026-09-26T00:00:00Z');
const table = (name: string, rows: (url: URL) => JsonBodyType[]): HttpHandler =>
  http.get(`*/${name}`, ({ request }) =>
    HttpResponse.json({ [name]: rows(new URL(request.url)), next_page_token: '' })
  );
const failing = (name: string): HttpHandler => http.get(`*/${name}`, () => new HttpResponse(null, { status: 500 }));

/** 1,000 validators at noon today, whenever that is, and 10 more on each day before it */
const counts = (): JsonBodyType[] => {
  const today = Math.floor(Date.now() / 1000 / DAY) * DAY;
  return Array.from({ length: 120 }, (_, i) => ({
    day_start_date: dayOf(today - i * DAY),
    epoch_start_date_time: today - i * DAY + (i === 0 ? DAY / 2 : DAY - 384),
    credential_type: '0x00',
    validator_count: 1000 + 10 * i,
    active_balance: (900 + 10 * i) * 40e9,
  }));
};
/** 10 conversions on each complete day, except 40 on one of them 100 days ago */
const operations = Array.from({ length: 400 }, (_, i) => ({
  day_start_date: dayOf(TODAY - i * DAY),
  operation: 'bls_to_execution_change',
  validator_count: i === 0 ? 1 : i === 100 ? 40 : 10,
}));
const holder = (organisation: string, state: string, validator_count: number): JsonBodyType => ({
  day_start_date: dayOf(TODAY),
  organisation,
  operator_organisation: organisation,
  state,
  validator_count,
  balance: validator_count * 40e9,
});
const holders = [
  holder('unknown', 'active', 500),
  holder('unknown', 'silent', 60),
  holder('unknown', 'exited', 40),
  holder('kiln', 'active', 300),
  holder('allnodes', 'active', 100),
];
const deposit = (status: string, slot_start_date_time: number, created?: string, type = ''): JsonBodyType => ({
  slot_start_date_time,
  pubkey: '0xaa',
  amount: 32e9,
  status,
  validator_created_date_time: created === undefined ? null : at(created),
  validator_credential_type: type,
});
const deposits = [
  deposit('created', at('2025-06-01T00:00:00Z'), '2025-06-10T00:00:00Z', '0x00'),
  deposit('created', at('2026-07-20T00:00:00Z'), '2026-08-01T00:00:00Z', '0x01'),
  deposit('created', at('2026-07-20T00:00:00Z'), '2026-08-02T00:00:00Z', '0x00'),
  deposit('pending', TODAY),
  deposit('skipped', at('2026-10-08T00:00:00Z')),
];

const days = (url: URL): string[] => url.searchParams.get('day_start_date_in_values')?.split(',') ?? [];

/** Handlers for the tables behind the 0x00 validators page */
export const blsValidatorsHandlers = {
  success: [
    table('fct_validator_count_by_credential_type_daily', counts),
    table('fct_validator_operation_daily', () => operations),
    table('fct_validator_bls_credential_by_entity_daily', () => holders),
    table('fct_validator_stake_by_entity_daily', url =>
      days(url).flatMap((day, i) => [
        {
          day_start_date: day,
          organisation: 'unknown',
          operator_organisation: 'unknown',
          active_validator_count: i === 0 ? 800 : 560,
        },
        {
          day_start_date: day,
          organisation: 'allnodes',
          operator_organisation: 'allnodes',
          active_validator_count: i === 0 ? 180 : 100,
        },
        {
          day_start_date: day,
          organisation: 'kiln',
          operator_organisation: 'allnodes',
          active_validator_count: 300,
        },
      ])
    ),
    table('fct_validator_bls_credential_deposit', () => deposits),
    table('fct_validator_queue_daily', () => [{ day_start_date: dayOf(TODAY), pending_deposit_count: 14 }]),
    table('dim_validator_label', () => [
      { role: 'organisation', label: 'kiln', display_name: 'Kiln' },
      { role: 'organisation', label: 'allnodes', display_name: 'Allnodes' },
    ]),
  ],
  holdersFailure: failing('fct_validator_bls_credential_by_entity_daily'),
  /** Nothing is known about the holders' active validators 30 days ago */
  stakeFailure: failing('fct_validator_stake_by_entity_daily'),
  countFailure: failing('fct_validator_count_by_credential_type_daily'),
  /** The count stopped two days ago, on 24 September */
  lateCount: table('fct_validator_count_by_credential_type_daily', () => counts().slice(2)),
};
