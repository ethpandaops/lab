/** Glamsterdam's mainnet epoch as penciled in (Jan 26 2027), used until the network config schedules the fork */
export const PENCILED_IN_GLOAS: Record<string, number> = { mainnet: 505_600 };

export const PACE_DAYS = 30;

/** Attestation committees per slot under EIP-8530, down from 64 */
export const PQ_COMMITTEES_PER_SLOT = 16;

export const ACDT_106_URL = 'https://forkcast.org/calls/acdt/106/';

/** When Francesco D'Amato's estimate at ACDT #106 had each share of mainnet stake on 0x02, keyed by target label */
export const ACDT_106_ESTIMATES: Record<string, Record<string, string>> = {
  mainnet: { '⅔': 'Mid Feb 2027', '75%': 'Mid Mar 2027', '90%': 'End of Apr 2027' },
};
