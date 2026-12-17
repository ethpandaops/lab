import { describe, expect, it } from 'vitest';

import type { FctBridgeEscrowBalanceDaily, FctBridgeProofDaily } from '@/api/types.gen';

import {
  chainProofs,
  ethHeldByDay,
  formatChange,
  formatDuration,
  proofCadence,
  proofsChainName,
  sharedCustodian,
  writtenDays,
} from './bridges';

const ETH = 10n ** 18n;

describe('formatDuration', () => {
  it('picks minutes, hours or days by size', () => {
    expect(formatDuration(1920)).toBe('32 min');
    expect(formatDuration(3590)).toBe('1.0 h');
    expect(formatDuration(6120)).toBe('1.7 h');
    expect(formatDuration(2 * 86_400 - 1)).toBe('48.0 h');
    expect(formatDuration(371_520)).toBe('4.3 d');
  });
});

describe('writtenDays', () => {
  it('stops at the latest day a table has written, so an unprocessed day isn’t read as empty', () => {
    expect(
      writtenDays(
        ['2026-12-14', '2026-12-15', '2026-12-16'],
        [{ day_start_date: '2026-12-14' }, { day_start_date: '2026-12-15' }]
      )
    ).toEqual(['2026-12-14', '2026-12-15']);
    expect(writtenDays(['2026-12-16'], [])).toEqual([]);
  });
});

describe('formatChange', () => {
  it('signs the change with a true minus', () => {
    expect(formatChange(1000, 909)).toBe('−9.1%');
    expect(formatChange(200, 233)).toBe('+16.5%');
  });
});

describe('ethHeldByDay', () => {
  const row = (over: Partial<FctBridgeEscrowBalanceDaily>): FctBridgeEscrowBalanceDaily => ({
    day_start_date: '2026-12-16',
    chain: 'op_mainnet',
    address: '0xa',
    token_address: '',
    balance: String(100n * ETH),
    is_custody: true,
    shared_with: [],
    ...over,
  });

  it('sums custody ETH per chain and day, leaving out tokens and retired contracts', () => {
    const held = ethHeldByDay([
      row({}),
      row({ address: '0xb', balance: String(23n * ETH) }),
      row({ address: '0xc', is_custody: false, balance: String(999n * ETH) }),
      row({ address: '0xd', token_address: '0xusdc', balance: String(5n * ETH) }),
      row({ chain: 'base', balance: String(7n * ETH) }),
      row({ day_start_date: '2026-12-15', balance: String(50n * ETH) }),
    ]);
    expect(held.get('2026-12-16')?.get('op_mainnet')).toBe(123);
    expect(held.get('2026-12-16')?.get('base')).toBe(7);
    expect(held.get('2026-12-15')?.get('op_mainnet')).toBe(50);
  });

  it('finds the chain whose contract holds a shared chain’s ETH on the day', () => {
    const rows = [
      row({ shared_with: ['unichain'] }),
      row({ day_start_date: '2026-12-01', chain: 'unichain', shared_with: [] }),
    ];
    expect(sharedCustodian(rows, 'unichain', '2026-12-16')).toBe('op_mainnet');
    expect(sharedCustodian(rows, 'unichain', '2026-12-01')).toBeUndefined();
  });
});

describe('chainProofs', () => {
  const rows: FctBridgeProofDaily[] = [
    {
      day_start_date: '2026-12-14',
      chain: 'unichain',
      kind: 'dispute_game',
      created_count: 10,
      contested_count: 1,
      resolved_for_count: 9,
      resolved_against_count: 1,
      max_gap_seconds: 7200,
      latest_created_date_time: 1_000,
      shared_with: [],
    },
    {
      day_start_date: '2026-12-15',
      chain: 'op_mainnet',
      kind: 'dispute_game',
      created_count: 20,
      contested_count: 0,
      resolved_for_count: 20,
      resolved_against_count: 0,
      max_gap_seconds: 3600,
      latest_created_date_time: 90_000,
      shared_with: ['unichain'],
    },
    {
      day_start_date: '2026-12-14',
      chain: 'op_mainnet',
      kind: 'dispute_game',
      created_count: 5,
      contested_count: 0,
      resolved_for_count: 5,
      resolved_against_count: 0,
      max_gap_seconds: 9000,
      latest_created_date_time: 50_000,
      shared_with: [],
    },
    {
      day_start_date: '2026-12-14',
      chain: 'base',
      kind: 'dispute_game',
      created_count: 60,
      contested_count: 0,
      resolved_for_count: 60,
      resolved_against_count: 0,
      max_gap_seconds: 1800,
      latest_created_date_time: 100_000,
      shared_with: [],
    },
  ];

  const days = ['2026-12-14', '2026-12-15', '2026-12-16'];

  it('keeps a shared factory apart from each chain’s own, averages from its first day, and counts the time since the latest creation as a gap', () => {
    const now = 100_000;
    expect(chainProofs(rows, 'unichain', days, now)).toEqual([
      {
        chain: 'op_mainnet',
        sharedWith: ['unichain'],
        kind: 'dispute_game',
        created: 20,
        contested: 0,
        resolvedFor: 20,
        resolvedAgainst: 0,
        averageGap: 8640,
        longestGap: 10_000,
      },
      {
        chain: 'unichain',
        sharedWith: [],
        kind: 'dispute_game',
        created: 10,
        contested: 1,
        resolvedFor: 9,
        resolvedAgainst: 1,
        averageGap: 25_920,
        longestGap: 99_000,
      },
    ]);
    expect(chainProofs(rows, undefined, days, now).map(proofsChainName)).toEqual([
      'Base',
      'OP Mainnet',
      'OP Mainnet + Unichain',
      'Unichain',
    ]);
  });

  it('gives a chain its own and its shared factory’s proofs together for the overview', () => {
    expect(proofCadence(rows, 'unichain', days, 100_000)).toEqual([
      { kind: 'dispute_game', averageGap: 8640, longestGap: 10_000 },
    ]);
    expect(proofCadence(rows, 'lighter', days, 100_000)).toEqual([]);
  });
});
