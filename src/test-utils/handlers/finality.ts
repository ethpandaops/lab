import { http, HttpResponse } from 'msw';
import type { FctFinalizedCheckpointAgreement, IntFinalizedCheckpointByNode } from '@/api';
import type { Bounds } from '@/hooks/useBounds';
import { BASE_URL, PATH_PREFIX } from '@/utils/api-config';

/** Start of the epoch the finality fixtures cover */
export const FINALITY_EPOCH_START = 1797480000;

const ROOT = `0x${'a'.repeat(64)}`;
const OTHER_ROOT = `0x${'b'.repeat(64)}`;

const boundsUrl = `${BASE_URL}${PATH_PREFIX}/:network/bounds`;
const agreementUrl = '*/fct_finalized_checkpoint_agreement';
const nodesUrl = '*/int_finalized_checkpoint_by_node';

const bounds: Bounds = {
  fct_finalized_checkpoint_agreement: { min: FINALITY_EPOCH_START - 86_400, max: FINALITY_EPOCH_START + 3600 },
};

const node = (name: string, client: string, root = ROOT, roots = 1): IntFinalizedCheckpointByNode => ({
  epoch: 496500,
  epoch_start_date_time: FINALITY_EPOCH_START,
  meta_client_name: name,
  meta_consensus_implementation: client,
  meta_consensus_version: 'v1.0.0',
  block_root: root,
  reported_block_root_count: roots,
});

const agreement = (overrides: Partial<FctFinalizedCheckpointAgreement>): FctFinalizedCheckpointAgreement => ({
  epoch: 496500,
  epoch_start_date_time: FINALITY_EPOCH_START,
  block_root: ROOT,
  node_count: 3,
  block_root_node_count: 3,
  block_root_count: 1,
  node_count_by_implementation: { lighthouse: 2, teku: 1 },
  first_event_date_time: (FINALITY_EPOCH_START + 767) * 1_000_000,
  ...overrides,
});

/** MSW handlers for the finality tables (xatu-cbt#523), one per state a test or story needs. */
export const finalityHandlers = {
  bounds: http.get(boundsUrl, () => HttpResponse.json(bounds)),
  noTables: http.get(boundsUrl, () => HttpResponse.json({})),
  /** Every node on one root */
  agreed: [
    http.get(agreementUrl, () => HttpResponse.json({ fct_finalized_checkpoint_agreement: [agreement({})] })),
    http.get(nodesUrl, () =>
      HttpResponse.json({
        int_finalized_checkpoint_by_node: [node('n-1', 'lighthouse'), node('n-2', 'lighthouse'), node('n-3', 'teku')],
      })
    ),
  ],
  /** One teku node on another root */
  disputed: [
    http.get(agreementUrl, () =>
      HttpResponse.json({
        fct_finalized_checkpoint_agreement: [agreement({ block_root_node_count: 2, block_root_count: 2 })],
      })
    ),
    http.get(nodesUrl, () =>
      HttpResponse.json({
        int_finalized_checkpoint_by_node: [
          node('n-1', 'lighthouse'),
          node('n-2', 'lighthouse'),
          node('n-3', 'teku', OTHER_ROOT),
        ],
      })
    ),
  ],
  /** Every node's first root agrees, but one node's root changed afterwards */
  changed: [
    http.get(agreementUrl, () => HttpResponse.json({ fct_finalized_checkpoint_agreement: [agreement({})] })),
    http.get(nodesUrl, () =>
      HttpResponse.json({
        int_finalized_checkpoint_by_node: [
          node('n-1', 'lighthouse', ROOT, 2),
          node('n-2', 'lighthouse'),
          node('n-3', 'teku'),
        ],
      })
    ),
  ],
  failure: [
    http.get(agreementUrl, () => HttpResponse.json({ message: 'unavailable' }, { status: 503 })),
    http.get(nodesUrl, () => HttpResponse.json({ message: 'unavailable' }, { status: 503 })),
  ],
};
