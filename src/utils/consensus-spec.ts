/** The consensus-specs commit whose rules the PQ-Orbit pages follow. Their links to it name a line of the config */
export const SPECS_COMMIT = 'b7568632697193ad344fb4146e6596f7c37fc225';

/**
 * Mainnet values in the consensus-specs configs and presets, under the specs' own names and in their own units (Gwei
 * for amounts of ETH). `pnpm check:spec` compares them with the specs' latest.
 */
export const SPEC = {
  /** The epoch Glamsterdam activates */
  GLOAS_FORK_EPOCH: 505_600,
  /** Validators in the core, the only votes that count for finality and fork choice */
  CORE_SIZE: 7168,
  /** Validators outside the core drawn to vote with it each epoch */
  ORBIT_SIZE: 1024,
  MAX_EFFECTIVE_BALANCE_ELECTRA: 2_048_000_000_000,
  MAX_EFFECTIVE_BALANCE_IZAR: 8_192_000_000_000,
  MIN_PER_EPOCH_CHURN_LIMIT_ELECTRA: 128_000_000_000,
  MAX_PER_EPOCH_ACTIVATION_EXIT_CHURN_LIMIT: 256_000_000_000,
  MAX_PER_EPOCH_ACTIVATION_CHURN_LIMIT_GLOAS: 256_000_000_000,
  CHURN_LIMIT_QUOTIENT: 65_536,
  CHURN_LIMIT_QUOTIENT_GLOAS: 32_768,
  CONSOLIDATION_CHURN_LIMIT_QUOTIENT: 65_536,
  MIN_VALIDATOR_WITHDRAWABILITY_DELAY: 256,
} as const;

/** ETH in an amount the specs give in Gwei */
export const specEth = (gwei: number): number => gwei / 1e9;
