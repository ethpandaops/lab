import { z } from 'zod';

/** Time windows the page offers, in complete UTC days */
export const WINDOWS = [
  { value: '7d', label: '7d', days: 7 },
  { value: '30d', label: '30d', days: 30 },
  { value: '90d', label: '90d', days: 90 },
  { value: '1y', label: '1y', days: 365 },
] as const;

export type EpochBoundaryWindow = (typeof WINDOWS)[number]['value'];

export const epochBoundarySearchSchema = z.object({
  t: z.enum(['7d', '30d', '90d', '1y']).optional(),
});

/** Default window */
export const DEFAULT_WINDOW: EpochBoundaryWindow = '30d';

/** Entities the entity table lists, by slot-0 failures */
export const ENTITY_ROWS = 8;

export const PAGE_SIZE = 10_000;

/** The rollups this page reads */
export const OUTCOME_TABLE = 'fct_slot_payload_outcome_by_slot_in_epoch_daily';
export const ENTITY_TABLE = 'fct_slot_payload_outcome_by_entity_daily';
export const FIRST_SEEN_TABLE = 'fct_block_first_seen_by_slot_in_epoch_daily';
export const IMPORT_TABLE = 'fct_block_import_by_slot_in_epoch_daily';
export const PAYLOAD_SEEN_TABLE = 'fct_block_payload_first_seen_by_slot_in_epoch_daily';
