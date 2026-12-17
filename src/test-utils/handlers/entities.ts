import { http, HttpResponse, type HttpHandler } from 'msw';
import type {
  DimEntityAlias,
  DimValidatorLabel,
  FctValidatorPerformanceByEntityRolling,
  FctValidatorStakeByEntityDaily,
} from '@/api';
import type { Network } from '@/hooks/useConfig/useConfig.types';

export const entitiesNetwork: Network = {
  name: 'mainnet',
  display_name: 'Mainnet',
  chain_id: 1,
  genesis_time: 1606824000,
  genesis_delay: 0,
  forks: { consensus: {} },
};

const GWEI = 1e9;

/** Organisation and operator organisation labels, with a whale cluster, a label nobody holds any more, and unknown */
const validatorLabelsFixture: DimValidatorLabel[] = [
  {
    role: 'organisation',
    label: 'lido',
    display_name: 'Lido',
    kind: 'liquid_staking_protocol',
    url: 'https://lido.fi',
    source: 'stakalytics',
    basis: 'derived',
    method: 'lido.signing_key',
    validator_count: 300,
  },
  {
    role: 'organisation',
    label: 'coinbase',
    display_name: 'Coinbase',
    kind: 'exchange',
    url: 'https://www.coinbase.com',
    source: 'stakalytics',
    basis: 'asserted',
    method: 'decision.attribute',
    validator_count: 200,
  },
  {
    role: 'organisation',
    label: 'bitmine',
    display_name: 'BitMine',
    kind: 'treasury',
    url: '',
    source: 'stakalytics',
    basis: 'inferred',
    method: 'decision.attribute',
    validator_count: 50,
  },
  {
    role: 'organisation',
    label: 'whale_0x00000000219ab540356cbb839cbe05303d7705fa',
    display_name: 'whale_0x00000000219ab540356cbb839cbe05303d7705fa',
    source: 'whale_cluster',
    basis: 'inferred',
    validator_count: 900,
  },
  { role: 'organisation', label: 'exited', display_name: 'Exited', source: 'stakalytics', validator_count: 0 },
  { role: 'organisation', label: 'unknown', display_name: 'unknown', source: '', validator_count: 400 },
  { role: 'operator_organisation', label: 'figment', display_name: 'Figment', validator_count: 150 },
  { role: 'operator_organisation', label: 'kiln', display_name: 'Kiln', validator_count: 100 },
  { role: 'operator_organisation', label: 'coinbase', display_name: 'Coinbase', validator_count: 200 },
];

/** Retired MigaLabs names as dim_entity_alias maps them (xatu-cbt#536, models/scripts/data/mainnet) */
const entityAliasFixture: DimEntityAlias[] = [
  { name: 'a41_lido', organisation: 'lido', operator_organisation: '', method: 'lido_operator' },
  { name: 'allnodes_lido', organisation: 'lido', operator_organisation: 'allnodes', method: 'lido_operator' },
  { name: 'BitMine', organisation: 'bitmine', operator_organisation: '', method: 'stakalytics_majority' },
];

const stake = (
  day: string,
  organisation: string,
  operator: string,
  credential: string,
  validators: number
): FctValidatorStakeByEntityDaily => ({
  day_start_date: day,
  organisation,
  operator_organisation: operator,
  credential_type: credential,
  active_validator_count: validators,
  active_effective_balance: validators * 32 * GWEI,
  active_balance: validators * 32 * GWEI,
});

/** The last two days of stake; Lido and Coinbase both run keys with Figment and Kiln, so operators cross entities */
const entityStakeFixture: FctValidatorStakeByEntityDaily[] = [
  stake('2026-12-15', 'lido', 'figment', '0x01', 90),
  stake('2026-12-15', 'lido', 'kiln', '0x01', 100),
  stake('2026-12-15', 'coinbase', 'coinbase', '0x01', 200),
  stake('2026-12-16', 'lido', 'figment', '0x01', 100),
  stake('2026-12-16', 'lido', 'figment', '0x02', 10),
  stake('2026-12-16', 'lido', 'kiln', '0x01', 90),
  stake('2026-12-16', 'coinbase', 'coinbase', '0x01', 150),
  stake('2026-12-16', 'coinbase', 'figment', '0x01', 50),
  stake('2026-12-16', 'unknown', 'unknown', '0x01', 400),
];

const rolling = (
  organisation: string,
  operator: string,
  duties: number,
  attested: number
): FctValidatorPerformanceByEntityRolling => ({
  period: '24h',
  organisation,
  operator_organisation: operator,
  period_start_date_time: 1797292800,
  period_end_date_time: 1797379200,
  total_duties: duties,
  attested_count: attested,
  missed_count: duties - attested,
  head_correct_count: attested,
  target_correct_count: attested,
  source_correct_count: attested,
  block_count: 0,
  mev_block_count: 0,
  orphaned_block_count: 0,
  missed_slot_count: 0,
});

/** The last 24 hours, one row per organisation and operator organisation */
const entityPerformanceFixture: FctValidatorPerformanceByEntityRolling[] = [
  rolling('lido', 'figment', 1000, 990),
  rolling('lido', 'kiln', 800, 780),
  rolling('coinbase', 'coinbase', 1500, 1490),
  rolling('coinbase', 'figment', 500, 495),
];

/** Applies the eq, ne and in_values filters a request carries to some rows */
function filtered<T extends object>(rows: T[], url: URL): T[] {
  let out = rows;
  for (const [key, value] of url.searchParams) {
    const match = /^(.*)_(eq|ne|in_values|like)$/.exec(key);
    const [, field, op] = match ?? [];
    if (field === undefined) continue;
    const values = value.split(',');
    out = out.filter(row => {
      const cell = String((row as Record<string, unknown>)[field] ?? '');
      if (op === 'eq') return cell === value;
      if (op === 'ne') return cell !== value;
      if (op === 'like') return cell.startsWith(value.replace(/%$/, ''));
      return values.includes(cell);
    });
  }
  return out;
}

const list = <T extends object>(table: string, rows: T[]): HttpHandler =>
  http.get(`*/${table}`, ({ request }) => HttpResponse.json({ [table]: filtered(rows, new URL(request.url)) }));

/** MSW handlers for the entity label, alias, stake and performance tables, per state a test needs. */
export const entitiesHandlers = {
  labels: list('dim_validator_label', validatorLabelsFixture),
  aliases: list('dim_entity_alias', entityAliasFixture),
  stake: list('fct_validator_stake_by_entity_daily', entityStakeFixture),
  latestDay: http.get('*/fct_validator_count_by_credential_type_daily', () =>
    HttpResponse.json({ fct_validator_count_by_credential_type_daily: [{ day_start_date: '2026-12-16' }] })
  ),
  performance: list('fct_validator_performance_by_entity_rolling', entityPerformanceFixture),
  failure: http.get('*/dim_*', () => new HttpResponse(null, { status: 500 })),
};
