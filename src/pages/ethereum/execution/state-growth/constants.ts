/**
 * The tables behind what state gas paid for, by day and by hour, from xatu-cbt's EIP-8037 gas split models. The state
 * size table is optional: without it the growth chart leaves out the measured line, which it always does by the hour.
 */
export const STATE_GAS_TABLES = {
  day: ['fct_execution_gas_dimension_daily', 'fct_transaction_state_gas_by_address_daily'],
  hour: ['fct_execution_gas_dimension_hourly', 'fct_transaction_state_gas_by_address_daily'],
};

/** EIP-8037's gas per new state byte */
export const COST_PER_STATE_BYTE = 1530;

/** 12-second slots in a 365-day year, as EIP-8037 counts them */
export const BLOCKS_PER_YEAR = 2_628_000;
