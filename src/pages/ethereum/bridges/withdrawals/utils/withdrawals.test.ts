import { describe, expect, it } from 'vitest';

import type { FctBridgeWithdrawalDaily, FctOpWithdrawal } from '@/api/types.gen';

import { chainWithdrawals, withdrawalExceptions } from './withdrawals';

const open = (hash: string, over: Partial<FctOpWithdrawal> = {}): FctOpWithdrawal => ({
  chain: 'op_mainnet',
  withdrawal_hash: hash,
  finalized: false,
  hash_matches: true,
  l2_sent_confirmed_false: false,
  needs_reproof: false,
  open_past_window: false,
  last_proven_date_time: 1797000000,
  ...over,
});

describe('chainWithdrawals', () => {
  const daily: FctBridgeWithdrawalDaily[] = [
    {
      day_start_date: '2026-12-15',
      chain: 'op_mainnet',
      proven_count: 4,
      finalized_count: 9,
      p50_proof_to_finalization_seconds_30d: 100,
    },
    {
      day_start_date: '2026-12-16',
      chain: 'op_mainnet',
      proven_count: 6,
      finalized_count: 0,
      p50_proof_to_finalization_seconds_30d: 200,
    },
    { day_start_date: '2026-12-16', chain: 'arbitrum_one', proven_count: null, finalized_count: 30 },
  ];

  it('sums the window, counts open withdrawals by kind and takes the latest 30-day median', () => {
    const recent = [
      open('0x1', { needs_reproof: true }),
      open('0x2', { open_past_window: true }),
      open('0x3'),
      open('0x4', { chain: 'base' }),
    ];
    const [arbitrum, op] = chainWithdrawals(['arbitrum_one', 'op_mainnet', 'lighter'], daily, recent);
    expect(op).toEqual({
      chain: 'op_mainnet',
      proven: 10,
      finalized: 9,
      open: 3,
      pastWindow: 1,
      reproving: 1,
      median: 200,
      p90: undefined,
    });
    expect(arbitrum).toMatchObject({ chain: 'arbitrum_one', proven: undefined, finalized: 30, open: undefined });
  });
});

describe('withdrawalExceptions', () => {
  it('lists not sent, then hash mismatches, then past window, oldest first, and leaves out ones waiting for a new proof', () => {
    const exceptions = withdrawalExceptions([
      open('0xlate', { open_past_window: true, last_proven_date_time: 2 }),
      open('0xearly', { open_past_window: true, last_proven_date_time: 1 }),
      open('0xreprove', { needs_reproof: true }),
      open('0xmismatch', { hash_matches: false, open_past_window: true }),
      open('0xnotsent', { l2_sent_confirmed_false: true, hash_matches: false }),
      open('0xdone', { finalized: true, l2_sent_confirmed_false: true }),
      open('0xfine'),
    ]);
    expect(exceptions.map(e => [e.kind, e.withdrawal.withdrawal_hash])).toEqual([
      ['not_sent', '0xnotsent'],
      ['hash_mismatch', '0xmismatch'],
      ['past_window', '0xearly'],
      ['past_window', '0xlate'],
    ]);
  });
});
