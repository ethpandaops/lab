import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';

import {
  fctValidatorCountByCredentialTypeDailyServiceList,
  fctValidatorStakeByWithdrawalAddressDailyServiceList,
} from '@/api/sdk.gen';
import type { FctValidatorStakeByWithdrawalAddressDaily } from '@/api/types.gen';
import { useNetwork } from '@/hooks/useNetwork';
import type { HolderView } from '@/pages/ethereum/post-quantum/orbit/constants';
import { addressGroups, type AddressGroup } from '@/pages/ethereum/post-quantum/orbit/utils/fork-rules';
import { fetchAllPages } from '@/utils/api-pagination';

export interface ProposalsData {
  /** The latest day the withdrawal-address table was built for */
  day: string | null;
  groups: AddressGroup[];
  /** Active validators, exiting ones included, on the latest day counted */
  validators: number | null;
  isLoading: boolean;
  error: Error | null;
}

/**
 * Stake by withdrawal address on the latest day the table holds, which it rebuilds from the current validator set,
 * and how many validators are active, for comparing proposals.
 */
export function useProposalsData(view: HolderView): ProposalsData {
  const { currentNetwork } = useNetwork();
  const network = currentNetwork?.name;

  const latest = useQuery({
    queryKey: ['pq-orbit', 'address-day', network],
    queryFn: async ({ signal }) => {
      const { data } = await fctValidatorStakeByWithdrawalAddressDailyServiceList({
        query: {
          day_start_date_ne: '1970-01-01',
          validator_count_gt: 0,
          order_by: 'day_start_date desc',
          page_size: 1,
        },
        signal,
        throwOnError: true,
      });
      return data.fct_validator_stake_by_withdrawal_address_daily?.[0]?.day_start_date ?? null;
    },
    enabled: !!network,
  });
  const day = latest.data ?? null;

  const rows = useQuery({
    queryKey: ['pq-orbit', 'addresses', network, day],
    queryFn: ({ signal }) =>
      fetchAllPages<FctValidatorStakeByWithdrawalAddressDaily>(
        fctValidatorStakeByWithdrawalAddressDailyServiceList,
        { query: { day_start_date_eq: day, validator_count_gt: 0, page_size: 10_000 } },
        'fct_validator_stake_by_withdrawal_address_daily',
        signal
      ),
    enabled: day !== null,
  });

  const counts = useQuery({
    queryKey: ['pq-orbit', 'validator-count', network],
    queryFn: async ({ signal }) => {
      const { data } = await fctValidatorCountByCredentialTypeDailyServiceList({
        query: { day_start_date_ne: '1970-01-01', order_by: 'day_start_date desc', page_size: 3 },
        signal,
        throwOnError: true,
      });
      const rows = data.fct_validator_count_by_credential_type_daily ?? [];
      const latestDay = rows[0]?.day_start_date;
      return rows
        .filter(row => row.day_start_date === latestDay)
        .reduce((sum, row) => sum + (row.active_validator_count ?? 0), 0);
    },
    enabled: !!network,
  });

  const groups = useMemo(() => addressGroups(rows.data ?? [], view), [rows.data, view]);

  const failure = [latest, rows, counts].map(q => q.error ?? q.failureReason).find(Boolean) ?? null;

  return {
    day,
    groups,
    validators: counts.data ?? null,
    isLoading: !network || (!failure && (latest.isLoading || (day !== null && rows.isLoading) || counts.isLoading)),
    error: failure,
  };
}
