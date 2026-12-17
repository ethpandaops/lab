import { describe, expect, it } from 'vitest';

import type { FctBlockOrphanedForkChoiceByNode } from '@/api/types.gen';

import { forkChoiceContest } from './fork-choice';

const GWEI = 1e9;
const ORPHAN = '0xorphan';
const row = (
  name: string,
  client: string,
  boost: boolean,
  orphanedEth: number,
  winningEth: number,
  moved: boolean,
  fork = '0xfork'
): FctBlockOrphanedForkChoiceByNode => ({
  slot: 15885810,
  orphaned_block_root: ORPHAN,
  orphaned_branch_block_root: ORPHAN,
  orphaned_branch_slot: 15885810,
  orphaned_weight: orphanedEth * GWEI,
  winning_block_root: '0xwinner',
  winning_slot: 15885811,
  winning_weight: winningEth * GWEI,
  fork_block_root: fork,
  meta_client_name: name,
  meta_consensus_implementation: client,
  proposer_boost_included: boost,
  moved,
  fork_choice_date_time: 1797000000_000_000,
});

describe('forkChoiceContest', () => {
  it('takes median weights from clients reporting the boost and counts moved nodes per client', () => {
    const contest = forkChoiceContest(
      [
        row('a', 'prysm', true, 43_488, 553_279, true),
        row('b', 'nimbus', true, 43_488, 553_279, true),
        row('c', 'teku', true, 43_488, 553_000, false),
        // Lighthouse leaves the boost out of the weights it reports, so the winner shows 0
        row('d', 'lighthouse', false, 43_488, 0, true),
        row('e', 'lighthouse', false, 43_488, 0, true),
        // Another orphaned block in the slot, ignored
        { ...row('f', 'prysm', true, 1, 1, true), orphaned_block_root: '0xother' },
      ],
      ORPHAN
    );
    expect(contest).toMatchObject({
      orphanedEth: 43_488,
      winningEth: 553_279,
      weightNodes: 3,
      withBoost: true,
      nodes: 5,
      clients: [
        { client: 'lighthouse', nodes: 2, moved: 2 },
        { client: 'nimbus', nodes: 1, moved: 1 },
        { client: 'prysm', nodes: 1, moved: 1 },
        { client: 'teku', nodes: 1, moved: 0 },
      ],
      forkChoiceMs: 1797000000_000,
    });
  });

  it('falls back to every node when no client reports the boost in its weights', () => {
    const contest = forkChoiceContest(
      [row('a', 'lighthouse', false, 10, 30, false), row('b', 'grandine', false, 20, 50, false)],
      ORPHAN
    );
    expect(contest).toMatchObject({ orphanedEth: 15, winningEth: 40, weightNodes: 2, withBoost: false, nodes: 2 });
  });

  it('shows the earliest fork when the block lost at two, whatever the row order', () => {
    const later = (name: string): FctBlockOrphanedForkChoiceByNode => ({
      ...row(name, 'prysm', true, 5, 6, false, '0xlater'),
      fork_slot: 15885809,
      winning_block_root: '0xorphanedwinner',
    });
    const earlier = (name: string): FctBlockOrphanedForkChoiceByNode => ({
      ...row(name, 'prysm', true, 5, 6, false, '0xearlier'),
      fork_slot: 15885808,
      winning_block_root: '0xcanonical',
    });
    const rows = [later('a'), later('b'), earlier('a'), earlier('b')];
    expect(forkChoiceContest(rows, ORPHAN)?.winningRoot).toBe('0xcanonical');
    expect(forkChoiceContest([...rows].reverse(), ORPHAN)?.winningRoot).toBe('0xcanonical');
  });

  it('takes the slot and the Forky time from the same middle dump, whatever the row order', () => {
    const dumped = (name: string, slot: number): FctBlockOrphanedForkChoiceByNode => ({
      ...row(name, 'prysm', true, 5, 6, false),
      fork_choice_slot: slot,
      fork_choice_date_time: slot * 12_000_000,
    });
    const rows = [dumped('a', 15885813), dumped('b', 15885811), dumped('c', 15885812)];
    for (const order of [rows, [...rows].reverse()]) {
      expect(forkChoiceContest(order, ORPHAN)).toMatchObject({
        forkChoiceSlot: 15885812,
        forkChoiceMs: 15885812 * 12_000,
      });
    }
  });

  it('is null for a block no node row covers', () => {
    expect(forkChoiceContest([], ORPHAN)).toBeNull();
  });
});
