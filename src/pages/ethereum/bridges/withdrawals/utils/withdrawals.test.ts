import { describe, expect, it } from 'vitest';

import type { FctOpWithdrawal } from '@/api/types.gen';

import { listedExceptions, withdrawalExceptions, type NotSentListing } from './withdrawals';

const open = (hash: string, over: Partial<FctOpWithdrawal> = {}): FctOpWithdrawal => ({
  chain: 'op_mainnet',
  withdrawal_hash: hash,
  finalized: false,
  hash_matches: true,
  l2_sent_confirmed_false: false,
  last_proven_date_time: 500,
  ...over,
});

describe('withdrawalExceptions', () => {
  it('lists open withdrawals proven in the window with no matching L2 message, then hash mismatches, then needing a new proof, then ready and not finalized, oldest first', () => {
    const exceptions = withdrawalExceptions(
      [
        open('0xlate', { hash_matches: false, last_proven_date_time: 900 }),
        open('0xearly', { hash_matches: false, last_proven_date_time: 300 }),
        open('0xnotsent', { l2_sent_confirmed_false: true, hash_matches: false }),
        open('0xold', { l2_sent_confirmed_false: true, last_proven_date_time: 99 }),
        open('0xdone', { finalized: true, l2_sent_confirmed_false: true }),
        open('0xunknown', { hash_matches: undefined, l2_sent_confirmed_false: false }),
        open('0xfine'),
        open('0xready', { open_past_window: true, last_proven_date_time: 200 }),
        open('0xreprove', { needs_reproof: true, last_proven_date_time: 800 }),
        open('0xreprovemismatch', { needs_reproof: true, hash_matches: false, last_proven_date_time: 950 }),
      ],
      100
    );
    expect(exceptions.map(e => [e.kind, e.withdrawal.withdrawal_hash])).toEqual([
      ['not_sent', '0xnotsent'],
      ['hash_mismatch', '0xearly'],
      ['hash_mismatch', '0xlate'],
      ['hash_mismatch', '0xreprovemismatch'],
      ['needs_reproof', '0xreprove'],
      ['open_past_window', '0xready'],
    ]);
  });
});

describe('listedExceptions', () => {
  const exceptions = withdrawalExceptions(
    [
      open('0xopen', { l2_sent_confirmed_false: true, latest_proof_dispute_game_status: 'in_progress' }),
      open('0xlost', { l2_sent_confirmed_false: true, latest_proof_dispute_game_status: 'challenger_wins' }),
      open('0xmismatch', { hash_matches: false }),
    ],
    100
  );
  const hashes = (listing: NotSentListing): [string[], number] => {
    const { rows, unlisted } = listedExceptions(exceptions, listing);
    return [rows.map(e => e.withdrawal.withdrawal_hash ?? ''), unlisted];
  };

  it('lists every exception, only the no-matching-message ones whose game resolved, or none of them with a count', () => {
    expect(hashes('all')).toEqual([['0xopen', '0xlost', '0xmismatch'], 0]);
    expect(hashes('resolved')).toEqual([['0xlost', '0xmismatch'], 1]);
    expect(hashes('count')).toEqual([['0xmismatch'], 2]);
  });
});
