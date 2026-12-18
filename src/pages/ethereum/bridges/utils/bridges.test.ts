import { describe, expect, it } from 'vitest';

import type {
  FctBridgeEscrowBalanceDaily,
  FctBridgeProofDaily,
  FctOpDisputeGame,
  FctOpWithdrawal,
} from '@/api/types.gen';

import {
  batchProofs,
  chainProofs,
  coversChain,
  ethHeldByDay,
  finalizationTimes,
  formatChange,
  formatDuration,
  parseChains,
  proofCadence,
  proofsChainName,
  sharedCustodian,
  toClaims,
  writtenDays,
} from './bridges';

const ETH = 10n ** 18n;

describe('parseChains', () => {
  it('reads the picked chains in page order, and every chain as unset', () => {
    expect(parseChains('unichain,base,nope,base')).toEqual(['base', 'unichain']);
    expect(parseChains('lighter')).toEqual(['lighter']);
    expect(parseChains('')).toBeUndefined();
    expect(parseChains('nope')).toBeUndefined();
    expect(parseChains('base,arbitrum_one,op_mainnet,unichain,robinhood_chain,lighter,layerzero')).toBeUndefined();
  });

  it('matches a row on any picked chain, its own or one it is shared with', () => {
    const shared = { chain: 'op_mainnet', shared_with: ['unichain'] };
    expect(coversChain(shared, ['base', 'unichain'])).toBe(true);
    expect(coversChain(shared, ['base', 'lighter'])).toBe(false);
    expect(coversChain({ chain: 'lighter' }, ['base', 'lighter'])).toBe(true);
    expect(coversChain({ chain: 'lighter' }, undefined)).toBe(true);
  });
});

describe('formatDuration', () => {
  it('picks minutes, hours or days by size', () => {
    expect(formatDuration(1920)).toBe('32 min');
    expect(formatDuration(3590)).toBe('1.0 h');
    expect(formatDuration(6120)).toBe('1.7 h');
    expect(formatDuration(2 * 86_400 - 1)).toBe('48.0 h');
    expect(formatDuration(371_520)).toBe('4.3 d');
  });
});

describe('formatChange', () => {
  it('signs the change with a true minus', () => {
    expect(formatChange(1000, 909)).toBe('−9.1%');
    expect(formatChange(200, 233)).toBe('+16.5%');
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
  const game = (over: Partial<FctOpDisputeGame>): FctOpDisputeGame => ({
    chain: 'unichain',
    shared_with: [],
    game_address: '0xg',
    move_count: 0,
    status: 'defender_wins',
    ...over,
  });
  const claims = toClaims(
    [
      game({ game_address: '0x1', created_date_time: 1_000 }),
      game({ game_address: '0x2', created_date_time: 4_000, move_count: 2, status: 'challenger_wins' }),
      game({
        game_address: '0x3',
        chain: 'op_mainnet',
        shared_with: ['unichain'],
        created_date_time: 6_000,
        status: 'in_progress',
      }),
      game({ game_address: '0x4', chain: 'op_mainnet', shared_with: ['unichain'], created_date_time: 7_000 }),
      game({ game_address: '0x5', chain: 'base', created_date_time: 500 }),
      game({ game_address: '0x0', created_date_time: 100 }),
    ],
    [{ chain: 'arbitrum_one', assertion_hash: '0xa', block_date_time: 2_000, sibling_count: 0, status: 'rejected' }]
  );

  it('keeps a shared factory apart from each chain’s own, and stops a replaced factory’s gaps at its last game', () => {
    expect(chainProofs(claims, ['unichain'])).toEqual([
      {
        chain: 'op_mainnet',
        sharedWith: ['unichain'],
        kind: 'dispute_game',
        created: 2,
        contested: 0,
        resolvedFor: 1,
        resolvedAgainst: 0,
        averageGap: 1_000,
        longestGap: 1_000,
      },
      {
        chain: 'unichain',
        sharedWith: [],
        kind: 'dispute_game',
        created: 3,
        contested: 1,
        resolvedFor: 2,
        resolvedAgainst: 1,
        averageGap: 1_950,
        replacedAfter: 4_000,
        longestGap: 3_000,
      },
    ]);
  });

  it('counts the time from a chain’s latest claim to the newest claim of any chain', () => {
    const rows = chainProofs(claims, undefined);
    expect(rows.map(proofsChainName)).toEqual(['Base', 'Arbitrum One', 'OP Mainnet + Unichain', 'Unichain']);
    expect(rows[0]).toMatchObject({ averageGap: null, longestGap: 6_500 });
    expect(rows[1]).toMatchObject({ kind: 'assertion', contested: 1, resolvedAgainst: 1, longestGap: 5_000 });
  });

  it('has no longest gap for a replaced factory with one claim', () => {
    const rows = chainProofs(
      toClaims(
        [
          game({ game_address: '0x1', created_date_time: 100 }),
          game({ game_address: '0x2', chain: 'op_mainnet', shared_with: ['unichain'], created_date_time: 900 }),
        ],
        []
      ),
      ['unichain']
    );
    expect(rows[1]).toMatchObject({ chain: 'unichain', replacedAfter: 100, averageGap: null, longestGap: null });
  });

  it('gives a chain its own and its shared factory’s games together for the overview', () => {
    expect(proofCadence(claims, 'unichain')).toEqual([{ kind: 'dispute_game', averageGap: 1_725, longestGap: 3_000 }]);
    expect(proofCadence(claims, 'lighter')).toEqual([]);
  });
});

describe('batchProofs', () => {
  const day = (day_start_date: string, over: Partial<FctBridgeProofDaily>): FctBridgeProofDaily => ({
    chain: 'lighter',
    kind: 'lighter_batch',
    day_start_date,
    ...over,
  });
  const days = ['2026-12-13', '2026-12-14', '2026-12-15', '2026-12-16'];

  it('averages over every day from the first with batches, and counts the time from the latest batch to the newest claim', () => {
    const [row] = batchProofs(
      [
        day('2026-12-14', { created_count: 100, max_gap_seconds: 2_000, latest_created_date_time: 1_000 }),
        day('2026-12-15', { created_count: 80, max_gap_seconds: 1_500, latest_created_date_time: 5_000 }),
      ],
      days,
      toClaims([{ chain: 'base', game_address: '0x1', created_date_time: 9_000 }], [])
    );
    expect(row).toMatchObject({ kind: 'lighter_batch', created: 180, averageGap: 1_440, longestGap: 4_000 });
    expect(batchProofs([], days, [])).toEqual([]);
  });
});

describe('finalizationTimes', () => {
  const withdrawal = (over: Partial<FctOpWithdrawal>): FctOpWithdrawal => ({
    chain: 'op_mainnet',
    finalized: true,
    last_proven_date_time: 0,
    finalized_date_time: 1_000,
    ...over,
  });

  it('times each chain’s finalizations in the window from the proof, with nearest-rank median and p90, timing only withdrawals one account proved', () => {
    const rows = [100, 200, 300, 400, 500, 600, 700, 800, 900, 1_000].map(seconds =>
      withdrawal({ last_proven_date_time: 2_000 - seconds, finalized_date_time: 2_000 })
    );
    expect(
      finalizationTimes(
        [
          ...rows,
          withdrawal({ last_proven_date_time: 0, finalized_date_time: 999 }),
          withdrawal({ finalized: false, finalized_date_time: undefined }),
          withdrawal({ chain: 'base', last_proven_date_time: 1_500, finalized_date_time: 2_500 }),
          withdrawal({ chain: 'base', last_proven_date_time: 100, proof_submitters: ['0xa', '0xb'] }),
        ],
        1_000,
        3_000
      )
    ).toEqual([
      { chain: 'op_mainnet', finalized: 10, median: 500, p90: 900 },
      { chain: 'base', finalized: 2, median: 1_000, p90: 1_000 },
    ]);
  });
});
