import { z } from 'zod';

import { glamsterdamSearchSchema } from '@/utils/glamsterdam-search';

/** The tables the page reads by day and by hour, from xatu-cbt's EIP-7928 block access list models */
export const ACCESS_LIST_TABLES = {
  day: ['fct_block_access_list_daily', 'int_block_access_list_parallelism'],
  hour: ['fct_block_access_list_hourly', 'int_block_access_list_parallelism'],
};

/** Blocks with fewer transactions than this leave out of the most overlap, which a few transactions fill */
export const MIN_OVERLAP_TRANSACTIONS = 20;

/** Blocks read for the ceiling by fullness, spread evenly across the range */
export const SAMPLE_BLOCKS = 1000;

/** The charts the ceiling card draws, and the order the latest day's blocks are listed in */
const CEILING_VIEWS = ['fullness', 'time'] as const;
const BLOCK_ORDERS = ['overlap', 'size', 'ceiling'] as const;
export type CeilingView = (typeof CEILING_VIEWS)[number];
export type BlockOrder = (typeof BLOCK_ORDERS)[number];

/** Every choice the page offers; an absent or unknown value means the first */
export const blockAccessListsSearchSchema = glamsterdamSearchSchema.extend({
  ceiling: z.enum(CEILING_VIEWS).optional().catch(undefined),
  blocks: z.enum(BLOCK_ORDERS).optional().catch(undefined),
});
