/**
 * The tables the page needs, from xatu-cbt's EIP-8037 gas split models. The state size table is optional: without
 * it the state growth chart leaves out the measured line.
 */
export const GAS_DIMENSION_TABLES = ['fct_execution_gas_dimension_daily', 'fct_transaction_state_gas_by_address_daily'];

/** EIP-8037's gas per new state byte */
export const COST_PER_STATE_BYTE = 1530;

/** 12-second slots in a 365-day year, as EIP-8037 counts them */
export const BLOCKS_PER_YEAR = 2_628_000;
