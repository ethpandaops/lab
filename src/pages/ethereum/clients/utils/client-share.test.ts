import { describe, it, expect } from 'vitest';
import {
  partnerRows,
  bucketShares,
  buildShareChartConfig,
  computeCoverage,
  formatClientName,
  normaliseClient,
  summariseClients,
  summarisePairs,
  toClientCountRecords,
  toDailyRecords,
  toEntityOptions,
  type ClientCountRecord,
  unfilteredNote,
} from './client-share';

const records: ClientCountRecord[] = [
  { key: '2026-10-17', consensusClient: 'lighthouse', executionClient: 'geth', blocks: 30 },
  { key: '2026-10-17', consensusClient: 'prysm', executionClient: 'nethermind', blocks: 10 },
  { key: '2026-10-17', consensusClient: 'unknown', executionClient: 'unknown', blocks: 60 },
  { key: '2026-10-18', consensusClient: 'lighthouse', executionClient: 'unknown', blocks: 20 },
  { key: '2026-10-18', consensusClient: 'prysm', executionClient: 'geth', blocks: 30 },
];

describe('normaliseClient', () => {
  it('should map empty names to unknown and lowercase the rest', () => {
    expect(normaliseClient(undefined)).toBe('unknown');
    expect(normaliseClient('  ')).toBe('unknown');
    expect(normaliseClient('Lighthouse')).toBe('lighthouse');
  });
});

describe('toClientCountRecords', () => {
  it('should key hourly rows by timestamp and daily rows by date, dropping empty rows', () => {
    expect(
      toClientCountRecords(
        [
          { hour_start_date_time: 1792382400, consensus_client: 'teku', execution_client: 'besu', block_count: 3 },
          { hour_start_date_time: 1792382400, consensus_client: 'teku', execution_client: 'geth', block_count: 0 },
        ],
        false
      )
    ).toEqual([{ key: '1792382400', consensusClient: 'teku', executionClient: 'besu', blocks: 3 }]);
    expect(toClientCountRecords([{ day_start_date: '2026-10-18', block_count: 5 }], true)).toEqual([
      { key: '2026-10-18', consensusClient: 'unknown', executionClient: 'unknown', blocks: 5 },
    ]);
  });
});

describe('toDailyRecords', () => {
  it('should key each hourly record by the UTC day its hour starts in', () => {
    const hourly: ClientCountRecord[] = [
      // 23:00 UTC is already the next day east of UTC; the bucket follows UTC
      { key: String(Date.UTC(2026, 9, 17, 23) / 1000), consensusClient: 'teku', executionClient: 'besu', blocks: 2 },
      { key: String(Date.UTC(2026, 9, 18, 0) / 1000), consensusClient: 'teku', executionClient: 'besu', blocks: 3 },
    ];
    expect(toDailyRecords(hourly).map(record => [record.key, record.blocks])).toEqual([
      ['2026-10-17', 2],
      ['2026-10-18', 3],
    ]);
  });
});

describe('summariseClients', () => {
  it('should total blocks per client with unknown last and identified shares', () => {
    const summary = summariseClients(records, 'consensus');
    expect(summary.map(s => s.client)).toEqual(['lighthouse', 'prysm', 'unknown']);
    expect(summary[0]).toMatchObject({ blocks: 50, share: (50 / 150) * 100, identifiedShare: (50 / 90) * 100 });
    expect(summary[2]).toMatchObject({ blocks: 60, share: 40, identifiedShare: null });
  });
});

describe('summarisePairs', () => {
  it('should total blocks per pair, largest first', () => {
    const pairs = summarisePairs(records);
    expect(pairs[0]).toMatchObject({ consensusClient: 'unknown', executionClient: 'unknown', blocks: 60, share: 40 });
    expect(pairs.find(p => p.consensusClient === 'prysm' && p.executionClient === 'geth')?.blocks).toBe(30);
  });
});

describe('computeCoverage', () => {
  it('should count blocks naming each layer and both', () => {
    expect(computeCoverage(records)).toEqual({ total: 150, withConsensus: 90, withExecution: 70, withBoth: 70 });
  });
});

describe('buildShareChartConfig', () => {
  const keys = ['2026-10-17', '2026-10-18', '2026-10-19'];

  it('should stack each client share per bucket including unknown', () => {
    const config = buildShareChartConfig(records, keys, 'consensus', true, false);
    expect(config.labels).toHaveLength(3);
    expect(config.series.map(s => s.name)).toEqual(['Lighthouse', 'Prysm', 'Unknown']);
    expect(config.series[0]?.data).toEqual([30, 40, null]);
    expect(config.series[2]?.data).toEqual([60, 0, null]);
    expect(config.series.every(s => s.stack === 'share')).toBe(true);
  });

  it('should leave unknown out and renormalise when identified only', () => {
    const config = buildShareChartConfig(records, keys, 'execution', true, true);
    expect(config.series.map(s => s.name)).toEqual(['Geth', 'Nethermind']);
    expect(config.series[0]?.data).toEqual([75, 100, null]);
  });
});

describe('bucketShares', () => {
  it('should return the shares for one bucket, unknown last', () => {
    expect(bucketShares(records, '2026-10-17', 'consensus', false)).toEqual({
      total: 100,
      items: [
        { client: 'lighthouse', blocks: 30, share: 30 },
        { client: 'prysm', blocks: 10, share: 10 },
        { client: 'unknown', blocks: 60, share: 60 },
      ],
    });
  });

  it('should drop unknown when identified only', () => {
    expect(bucketShares(records, '2026-10-17', 'consensus', true)).toEqual({
      total: 40,
      items: [
        { client: 'lighthouse', blocks: 30, share: 75 },
        { client: 'prysm', blocks: 10, share: 25 },
      ],
    });
  });
});

describe('formatClientName', () => {
  it('should capitalise client names and label unknown', () => {
    expect(formatClientName('lighthouse')).toBe('Lighthouse');
    expect(formatClientName('unknown')).toBe('Unknown');
    expect(formatClientName('nimbusel')).toBe('Nimbus EL');
    expect(formatClientName('trin-execution')).toBe('Trin Execution');
  });
});

describe('toEntityOptions', () => {
  it('lists named organisations with active validators by display name, largest first', () => {
    const options = toEntityOptions([
      { label: 'lido', display_name: 'Lido', source: 'stakalytics', validator_count: 100 },
      { label: 'kiln', display_name: 'Kiln', source: 'stakalytics', validator_count: 120 },
      { label: 'coinbase', display_name: '', source: 'stakalytics', validator_count: 100 },
      { label: 'whale_0xabc', display_name: 'whale_0xabc', source: 'whale_cluster', validator_count: 900 },
      { label: 'unknown', display_name: 'unknown', source: '', validator_count: 400 },
      { label: 'exited', display_name: 'Exited', source: 'stakalytics', validator_count: 0 },
      { label: '', display_name: '', source: '', validator_count: 500 },
    ]);
    expect(options).toEqual([
      { entity: 'kiln', label: 'Kiln', validators: 120 },
      { entity: 'coinbase', label: 'coinbase', validators: 100 },
      { entity: 'lido', label: 'Lido', validators: 100 },
    ]);
  });
});

describe('partnerRows', () => {
  it('should break a client down by partner from blocks and IP pairs, leaving unnamed partners out', () => {
    const records = [
      { key: 'a', consensusClient: 'lodestar', executionClient: 'geth', blocks: 30 },
      { key: 'b', consensusClient: 'lodestar', executionClient: 'nethermind', blocks: 10 },
      { key: 'b', consensusClient: 'lodestar', executionClient: 'unknown', blocks: 60 },
      { key: 'b', consensusClient: 'prysm', executionClient: 'geth', blocks: 500 },
    ];
    const pairs = [
      { consensus_client: 'lodestar', execution_client: 'nethermind', ip_count: 30 },
      { consensus_client: 'lodestar', execution_client: 'reth', ip_count: 10 },
      { consensus_client: 'lodestar', execution_client: 'meganode', ip_count: 50 },
      { consensus_client: 'prysm', execution_client: 'geth', ip_count: 900 },
    ];
    const { rows, unnamedBlocks } = partnerRows('lodestar', 'consensus', records, pairs);
    expect(unnamedBlocks).toBe(60);
    expect(rows.map(row => [row.client, row.blocks, row.blockShare, row.addresses, row.addressShare])).toEqual([
      ['geth', 30, 75, 0, 0],
      ['nethermind', 10, 25, 30, 75],
      ['reth', 0, 0, 10, 25],
    ]);
  });

  it('should read the pair from the execution side for execution clients', () => {
    const { rows } = partnerRows(
      'geth',
      'execution',
      [{ key: 'a', consensusClient: 'teku', executionClient: 'geth', blocks: 4 }],
      [{ consensus_client: 'teku', execution_client: 'geth', ip_count: 2 }]
    );
    expect(rows.map(row => [row.client, row.blockShare, row.addressShare])).toEqual([['teku', 100, 100]]);
  });
});

describe('unfilteredNote', () => {
  it('should leave P2P peers and Xatu nodes out only under an entity filter', () => {
    expect(unfilteredNote('consensus', undefined)).toBeUndefined();
    // No peer or Xatu node carries an entity
    expect(unfilteredNote('consensus', 'coinbase')).toBe(
      "P2P peers and Xatu nodes can't be attributed to an entity; clear the entity filter to compare."
    );
    expect(unfilteredNote('execution', 'coinbase')).toBe(
      "P2P peers can't be attributed to an entity; clear the entity filter to compare."
    );
  });
});
