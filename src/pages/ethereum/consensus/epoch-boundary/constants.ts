import { z } from 'zod';

/** Time windows the page offers, in complete UTC days */
export const WINDOWS = [
  { value: '7d', label: '7d', days: 7 },
  { value: '30d', label: '30d', days: 30 },
  { value: '90d', label: '90d', days: 90 },
  { value: '1y', label: '1y', days: 365 },
] as const;

export type EpochBoundaryWindow = (typeof WINDOWS)[number]['value'];

/** Every choice the page offers, so a link shows what its sender saw; an absent or unknown value means the default */
export const epochBoundarySearchSchema = z.object({
  t: z.enum(['7d', '30d', '90d', '1y']).optional().catch(undefined),
  /** The side of Gloas a window that holds the fork shows; the side since it when absent */
  side: z.enum(['before']).optional().catch(undefined),
  /** The outcome the share charts draw; orphaned or empty when absent */
  outcome: z.enum(['orphaned', 'empty', 'missed']).optional().catch(undefined),
  /** The arrival chart; one operator's blocks when absent */
  arrival: z.enum(['distribution', 'daily']).optional().catch(undefined),
  /** The slot-0 table a phone shows; orphans by operator when absent */
  by: z.enum(['sender']).optional().catch(undefined),
});

export type EpochBoundarySearch = z.infer<typeof epochBoundarySearchSchema>;

/** Page controls grow to a finger's size on touch screens */
export const CONTROL_CLASS = 'pointer-coarse:h-10';

/** Default window */
export const DEFAULT_WINDOW: EpochBoundaryWindow = '30d';

/** Rows the operator and sender tables list */
export const TABLE_ROWS = 6;

export const PAGE_SIZE = 10_000;

/** The rollups this page reads */
export const OUTCOME_TABLE = 'fct_slot_payload_outcome_by_slot_in_epoch_daily';
export const ENTITY_TABLE = 'fct_slot_payload_outcome_by_entity_daily';
export const FIRST_SEEN_TABLE = 'fct_block_first_seen_by_slot_in_epoch_daily';
export const IMPORT_TABLE = 'fct_block_import_by_slot_in_epoch_daily';
export const CLIENT_TABLE = 'fct_slot_payload_outcome_by_client_daily';
export const SLOT_TABLE = 'fct_slot_payload_outcome';
export const PROPOSER_TABLE = 'fct_block_proposer_by_entity';
export const PROPOSER_CLIENT_TABLE = 'int_slot_proposer_client';
export const EPOCH_START_TABLE = 'fct_block_first_seen_at_epoch_start';
export const ARRIVAL_HISTOGRAM_TABLE = 'fct_block_first_seen_histogram_by_slot_in_epoch_daily';
export const CLIENT_ENTITY_TABLE = 'fct_slot_payload_outcome_by_client_entity_daily';

/**
 * How often a canonical block's client inferred from its proposer's earlier graffiti matched the client its own graffiti
 * names, at slot 0 from 1 Dec 2025 to 20 Dec 2026
 */
export const INFERENCE_AGREEMENT: Record<string, number> = { mainnet: 0.926, hoodi: 0.985, sepolia: 0.993 };
