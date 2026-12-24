import { SPEC, specEth } from './consensus-spec';

const MIN_PER_EPOCH_CHURN_LIMIT_ETH = specEth(SPEC.MIN_PER_EPOCH_CHURN_LIMIT_ELECTRA);
const MAX_PER_EPOCH_ACTIVATION_EXIT_CHURN_LIMIT_ETH = specEth(SPEC.MAX_PER_EPOCH_ACTIVATION_EXIT_CHURN_LIMIT);

/** Epochs in a UTC day: 225 epochs of 32 twelve-second slots */
export const EPOCHS_PER_DAY = 225;

/**
 * ETH per epoch that consolidations may move, for a total active effective balance in ETH. Electra reserves what the
 * balance churn leaves above the activation and exit cap; Gloas (EIP-8061) derives it from the total stake alone.
 * Both round down to whole ETH, as the specs do.
 */
export function consolidationChurnEth(totalActiveEth: number, fork: 'electra' | 'gloas'): number {
  if (fork === 'gloas') return Math.floor(totalActiveEth / SPEC.CONSOLIDATION_CHURN_LIMIT_QUOTIENT);
  const balanceChurn = Math.max(MIN_PER_EPOCH_CHURN_LIMIT_ETH, Math.floor(totalActiveEth / SPEC.CHURN_LIMIT_QUOTIENT));
  return balanceChurn - Math.min(MAX_PER_EPOCH_ACTIVATION_EXIT_CHURN_LIMIT_ETH, balanceChurn);
}

/**
 * ETH per epoch that exits may take out, for a total active effective balance in ETH. Electra caps exits as it caps
 * activations; Gloas (EIP-8061) derives them from the total stake alone. Both round down to whole ETH, as the specs do.
 */
export function exitChurnEth(totalActiveEth: number, fork: 'electra' | 'gloas'): number {
  const quotient = fork === 'gloas' ? SPEC.CHURN_LIMIT_QUOTIENT_GLOAS : SPEC.CHURN_LIMIT_QUOTIENT;
  const churn = Math.max(MIN_PER_EPOCH_CHURN_LIMIT_ETH, Math.floor(totalActiveEth / quotient));
  return fork === 'gloas' ? churn : Math.min(MAX_PER_EPOCH_ACTIVATION_EXIT_CHURN_LIMIT_ETH, churn);
}
