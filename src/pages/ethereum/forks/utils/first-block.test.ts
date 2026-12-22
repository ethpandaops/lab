import { describe, expect, it } from 'vitest';

import type {
  FctAttestationFirstSeenChunked50Ms,
  FctBlockFirstSeenByNode,
  FctHeadFirstSeenByNode,
} from '@/api/types.gen';

import { headsByClient, medianArrival, voteBins } from './first-block';

describe('voteBins', () => {
  it('puts a vote on a bar edge in the bar it starts, and drops votes after the slot', () => {
    const vote = (ms: number, root: string, count: number): FctAttestationFirstSeenChunked50Ms => ({
      chunk_slot_start_diff: ms,
      block_root: root,
      attestation_count: count,
    });
    const bins = voteBins(
      [vote(3200, '0xa', 5), vote(3250, '0xa', 7), vote(3250, '0xb', 2), vote(3250, '0xc', 1), vote(12_000, '0xa', 99)],
      '0xa',
      12_000
    );
    expect(bins).toHaveLength(48);
    expect(bins[12]).toEqual({ from: 3000, block: 5, other: 0 });
    expect(bins[13]).toEqual({ from: 3250, block: 7, other: 3 });
    expect(bins.reduce((a, b) => a + b.block, 0)).toBe(12);
  });
});

describe('headsByClient', () => {
  it("keeps each node's earliest report and orders clients by name", () => {
    const head = (name: string, client: string, ms: number): FctHeadFirstSeenByNode => ({
      meta_client_name: name,
      meta_consensus_implementation: client,
      seen_slot_start_diff: ms,
    });
    expect(
      headsByClient([
        head('t1', 'teku', 9000),
        head('t1', 'teku', 4000),
        head('l1', 'lodestar', 3100),
        head('t2', 'teku', 100),
      ])
    ).toEqual([
      { client: 'lodestar', heads: [{ node: 'l1', ms: 3100 }] },
      {
        client: 'teku',
        heads: [
          { node: 't2', ms: 100 },
          { node: 't1', ms: 4000 },
        ],
      },
    ]);
  });
});

describe('medianArrival', () => {
  it('takes the middle of an even count, and nothing without a sighting', () => {
    const seen = (ms: number): FctBlockFirstSeenByNode => ({ seen_slot_start_diff: ms });
    expect(medianArrival([seen(10_000), seen(2900), seen(3100), seen(2800)])).toBe(3000);
    expect(medianArrival([])).toBeNull();
  });
});
