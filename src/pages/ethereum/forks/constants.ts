/** Days after a fork activates that its proposer table opens on the 24 hours before the fork */
export const REACH_OUT_DAYS_AFTER_FORK = 7;

/**
 * Networks whose fork pages leave out the proposer table. Mainnet's validator set makes its lookups run to about 2,000
 * requests a page load before most operators upgrade, over lab-backend's rate limit, until they are batched.
 */
export const REACH_OUT_DISABLED_NETWORKS: ReadonlySet<string> = new Set(['mainnet']);
