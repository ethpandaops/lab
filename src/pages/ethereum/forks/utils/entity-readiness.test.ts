import { describe, expect, it } from 'vitest';

import type { IntBlockGraffitiRelease } from '@/api/types.gen';
import {
  checkBlock,
  laggingLabel,
  toReachOutGroups,
  type CheckedBlock,
  type ForkMinVersions,
} from './entity-readiness';

const MIN_VERSIONS: ForkMinVersions = {
  consensus: new Map([
    ['lighthouse', 'v8.4.0-rc.1'],
    ['grandine', '3.0.0-rc.5'],
    ['lodestar', 'v2.0.0'],
  ]),
  execution: new Map([
    ['geth', 'v1.17.11'],
    ['reth', 'v2.12.0'],
  ]),
};

const block = (fields: Partial<IntBlockGraffitiRelease>): IntBlockGraffitiRelease => ({
  slot_start_date_time: 1000,
  proposer_index: 1,
  entity: 'a',
  consensus_client: 'unknown',
  consensus_client_release_status: 'none',
  execution_client: 'unknown',
  execution_client_release_status: 'none',
  ...fields,
});

const cl = (client: string, version: string, status = 'commit_match'): Partial<IntBlockGraffitiRelease> => ({
  consensus_client: client,
  consensus_client_version: version,
  consensus_client_release_status: status,
});
const el = (client: string, version: string, status = 'commit_match'): Partial<IntBlockGraffitiRelease> => ({
  execution_client: client,
  execution_client_version: version,
  execution_client_release_status: status,
});

describe('checkBlock', () => {
  it('flags an execution client below its minimum behind a ready consensus client', () => {
    const checked = checkBlock(block({ ...cl('lodestar', 'v2.0.0'), ...el('Geth', 'v1.17.10') }), MIN_VERSIONS);
    expect(checked.status).toBe('below');
    expect(checked.behind).toEqual([{ layer: 'execution', client: 'geth', version: 'v1.17.10', needs: 'v1.17.11' }]);
  });

  it('lists both layers when both are below', () => {
    const checked = checkBlock(block({ ...cl('lighthouse', 'v8.3.3'), ...el('reth', 'v2.8.1') }), MIN_VERSIONS);
    expect(checked.behind.map(behind => behind.layer)).toEqual(['consensus', 'execution']);
  });

  it('leaves a development build of an older release unknown, and counts one of a newer release ready', () => {
    expect(checkBlock(block(cl('grandine', '3.0.0-rc.4', 'commit_untagged')), MIN_VERSIONS).status).toBe('unknown');
    expect(checkBlock(block(cl('grandine', '3.0.0-rc.5', 'commit_untagged')), MIN_VERSIONS).status).toBe('ready');
  });

  it('does not trust an unresolved stated version or a client without a minimum', () => {
    expect(checkBlock(block(cl('lighthouse', 'v8.3.3', 'commit_unmatched')), MIN_VERSIONS).status).toBe('unknown');
    expect(checkBlock(block(cl('caplin', 'v1.0.0')), MIN_VERSIONS).status).toBe('unknown');
    expect(checkBlock(block(el('nethermind', '1.39.3')), MIN_VERSIONS).status).toBe('unknown');
  });

  it('counts a pre-release at or above the minimum as ready', () => {
    expect(checkBlock(block(cl('lighthouse', 'v8.4.0-rc.2')), MIN_VERSIONS).status).toBe('ready');
    expect(checkBlock(block(cl('lighthouse', 'v8.4.0-rc.0')), MIN_VERSIONS).status).toBe('below');
  });
});

describe('toReachOutGroups', () => {
  const at = (time: number, fields: Partial<IntBlockGraffitiRelease>, entity = 'a'): CheckedBlock =>
    checkBlock(block({ slot_start_date_time: time, entity, ...fields }), MIN_VERSIONS);

  it('keeps only groups with blocks below the minimum and counts their lag', () => {
    const groups = toReachOutGroups(
      [
        at(100, cl('lighthouse', 'v8.3.3')),
        at(200, cl('lighthouse', 'v8.3.3')),
        at(300, cl('lighthouse', 'v8.4.0-rc.2')),
        at(350, {}),
        at(400, cl('lighthouse', 'v8.4.0-rc.2')),
        at(500, cl('lighthouse', 'v8.4.0-rc.2'), 'ready-only'),
      ],
      block => block.entity ?? '',
      200
    );
    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({
      key: 'a',
      blocks: 5,
      known: 4,
      below: 2,
      belowRecent: 1,
      lastBelow: 200,
      readySince: 2,
      behind: [{ layer: 'consensus', client: 'lighthouse', version: 'v8.3.3', needs: 'v8.4.0-rc.1', blocks: 2 }],
    });
  });

  it('counts a block as ready since only when the layer that lagged is ready, and lists the lagging proposers', () => {
    const groups = toReachOutGroups(
      [
        { ...at(100, { ...cl('lodestar', 'v2.0.0'), ...el('geth', 'v1.17.10') }), proposerIndex: 7 },
        { ...at(200, { ...cl('lodestar', 'v2.0.0'), ...el('geth', 'v1.17.10') }), proposerIndex: 3 },
        at(300, cl('lodestar', 'v2.0.0')),
        at(400, { ...cl('lodestar', 'v2.0.0'), ...el('geth', 'v1.17.11') }),
      ],
      () => 'a',
      0
    );
    expect(groups[0]?.readySince).toBe(1);
    expect(groups[0]?.laggingProposers).toEqual([3, 7]);
  });

  it('sums versions across blocks, most blocks first', () => {
    const groups = toReachOutGroups(
      [at(1, el('geth', 'v1.17.10')), at(2, el('reth', 'v2.8.1')), at(3, el('reth', 'v2.8.1'))],
      () => 'a',
      0
    );
    expect(groups[0]?.behind.map(behind => [behind.client, behind.blocks])).toEqual([
      ['reth', 2],
      ['geth', 1],
    ]);
  });
});

describe('laggingLabel', () => {
  it('names how much of a group lags', () => {
    expect(laggingLabel(5, 5)).toBe('All');
    expect(laggingLabel(5, 10)).toBe('Most');
    expect(laggingLabel(2, 10)).toBe('Some');
    expect(laggingLabel(1, 10)).toBe('A few');
  });
});
