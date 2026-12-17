import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { dimValidatorServiceListOptions } from '@/api/@tanstack/react-query.gen';
import { dimValidatorAttributionServiceList } from '@/api/sdk.gen';
import type { DimValidatorAttribution } from '@/api/types.gen';
import { useNetwork } from '@/hooks/useNetwork';
import { fetchAllPages } from '@/utils/api-pagination';

/** A role label, or null when the validator has none */
const named = (label: string | undefined): string | null => (label && label !== 'unknown' ? label : null);

export interface ValidatorIdentity {
  index: number;
  pubkey: string;
  status: string;
  slashed: boolean;
  balanceEth: number;
  effectiveBalanceEth: number;
  withdrawalCredentials: string;
  credentialType: '0x00' | '0x01' | '0x02';
  /** Execution address for 0x01 / 0x02 credentials */
  withdrawalAddress: string | null;
  activationEligibilityEpoch: number | null;
  activationEpoch: number | null;
  exitEpoch: number | null;
  withdrawableEpoch: number | null;
  /** Organisation whose staking product holds the stake */
  entity: string | null;
  /** Staking product or protocol module that chose the operator, such as lido/1 */
  allocator: string | null;
  /** The single operator running the keys, such as lido/1/10 */
  operator: string | null;
  /** Organisation running the keys */
  operatorOrganisation: string | null;
  /** Whose ETH it is, where Stakalytics names someone other than the allocator */
  principal: string | null;
  /** Who holds the withdrawal address for another, where Stakalytics names someone */
  custodian: string | null;
}

/**
 * Current state, withdrawal credentials and attribution for a set of validators.
 */
export function useValidatorIdentity(indices: number[]): {
  identities: Map<number, ValidatorIdentity>;
  isLoading: boolean;
} {
  const enabled = indices.length > 0;

  const validators = useQuery({
    ...dimValidatorServiceListOptions({
      query: { validator_index_in_values: indices.join(','), page_size: 10_000 },
    }),
    enabled,
  });

  const { currentNetwork } = useNetwork();
  // Every interval of each validator; the current one is the interval still open
  const attributions = useQuery({
    queryKey: ['validators', 'attribution', currentNetwork?.name, indices.join(',')],
    queryFn: ({ signal }) =>
      fetchAllPages<DimValidatorAttribution>(
        dimValidatorAttributionServiceList,
        { query: { validator_index_in_values: indices.join(','), page_size: 10_000 } },
        'dim_validator_attribution',
        signal
      ),
    enabled: enabled && !!currentNetwork,
  });

  // Memoised so tables fed from this keep their page when the page re-renders
  const identities = useMemo(() => {
    const current = new Map(
      (attributions.data ?? []).filter(a => (a.to_epoch ?? null) === null).map(a => [a.validator_index ?? -1, a])
    );
    const out = new Map<number, ValidatorIdentity>();
    for (const v of validators.data?.dim_validator ?? []) {
      const index = v.validator_index ?? 0;
      const epoch = (e: number | null | undefined): number | null => (e === null || e === undefined ? null : Number(e));
      out.set(index, {
        index,
        pubkey: v.pubkey ?? '',
        status: v.status ?? 'unknown',
        slashed: v.slashed ?? false,
        balanceEth: Number(v.balance ?? 0) / 1e9,
        effectiveBalanceEth: Number(v.effective_balance ?? 0) / 1e9,
        withdrawalCredentials: v.withdrawal_credentials ?? '',
        credentialType: (v.credential_type ?? '0x00') as ValidatorIdentity['credentialType'],
        withdrawalAddress: v.withdrawal_address ?? null,
        activationEligibilityEpoch: epoch(v.activation_eligibility_epoch),
        activationEpoch: epoch(v.activation_epoch),
        exitEpoch: epoch(v.exit_epoch),
        withdrawableEpoch: epoch(v.withdrawable_epoch),
        entity: named(current.get(index)?.organisation),
        allocator: named(current.get(index)?.allocator),
        operator: named(current.get(index)?.operator),
        operatorOrganisation: named(current.get(index)?.operator_organisation),
        principal: named(current.get(index)?.principal),
        custodian: named(current.get(index)?.custodian),
      });
    }
    return out;
  }, [validators.data, attributions.data]);

  return {
    identities,
    isLoading: validators.isLoading || (attributions.isLoading && !attributions.failureReason),
  };
}
