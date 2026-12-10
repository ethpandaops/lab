/** The tables the page reads, from xatu-cbt's EIP-7928 block access list models */
export const PARALLELISM_TABLES = ['fct_block_access_list_daily', 'int_block_access_list_parallelism'];

/** Blocks with fewer transactions than this leave out of the most serial blocks, which a few transactions fill */
export const MIN_SERIAL_BLOCK_TRANSACTIONS = 20;
