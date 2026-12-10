/**
 * The tables the page needs, from xatu-cbt's EIP-8037 gas split models. The state size table is optional: without
 * it the state growth chart leaves out the measured line.
 */
export const GAS_DIMENSION_TABLES = ['fct_execution_gas_dimension_daily', 'fct_transaction_state_gas_by_address_daily'];

/** EIP-8037 derives its cost per state byte for this much state growth a year */
export const STATE_GROWTH_TARGET_GIB = 120;
