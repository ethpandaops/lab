import { delay, http, HttpResponse } from 'msw';
import type { FctBlockOrphanedForkChoiceByNode } from '@/api';
import type { Bounds } from '@/hooks/useBounds';
import { BASE_URL, PATH_PREFIX } from '@/utils/api-config';

/** The reference reorg: mainnet slot 15885810 lost to 15885811 */
export const FORK_CHOICE_SLOT_START = 1797453743;
export const FORK_CHOICE_ORPHAN = `0x${'3'.repeat(64)}`;

const GWEI = 1e9;
const boundsUrl = `${BASE_URL}${PATH_PREFIX}/:network/bounds`;
const rowsUrl = '*/fct_block_orphaned_fork_choice_by_node';

const bounds: Bounds = {
  fct_block_orphaned_fork_choice_by_node: {
    min: FORK_CHOICE_SLOT_START - 86_400,
    max: FORK_CHOICE_SLOT_START + 3600,
  },
};

const node = (name: string, client: string, boost: boolean, moved: boolean): FctBlockOrphanedForkChoiceByNode => ({
  slot: 15885810,
  slot_start_date_time: FORK_CHOICE_SLOT_START,
  orphaned_block_root: FORK_CHOICE_ORPHAN,
  orphaned_branch_block_root: FORK_CHOICE_ORPHAN,
  orphaned_branch_slot: 15885810,
  orphaned_weight: 43_488 * GWEI,
  winning_block_root: `0x${'c'.repeat(64)}`,
  winning_slot: 15885811,
  winning_weight: (boost ? 553_279 : 0) * GWEI,
  fork_slot: 15885809,
  fork_block_root: `0x${'d'.repeat(64)}`,
  meta_client_name: name,
  meta_consensus_implementation: client,
  proposer_boost_included: boost,
  moved,
  fork_choice_slot: 15885811,
  fork_choice_date_time: (FORK_CHOICE_SLOT_START + 13) * 1_000_000,
});

/** MSW handlers for fct_block_orphaned_fork_choice_by_node (xatu-cbt#524), one per state a test or story needs. */
export const forkChoiceHandlers = {
  bounds: http.get(boundsUrl, () => HttpResponse.json(bounds)),
  success: http.get(rowsUrl, () =>
    HttpResponse.json({
      fct_block_orphaned_fork_choice_by_node: [
        node('prysm-1', 'prysm', true, true),
        node('teku-1', 'teku', true, false),
        node('nimbus-1', 'nimbus', true, true),
        node('lighthouse-1', 'lighthouse', false, true),
      ],
    })
  ),
  pending: http.get(rowsUrl, async () => {
    await delay('infinite');
    return HttpResponse.json({});
  }),
  failure: http.get(rowsUrl, () => HttpResponse.json({ message: 'unavailable' }, { status: 503 })),
};
