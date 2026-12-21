import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';

import { fctValidatorStakeByEntityDailyServiceList, fctValidatorStakeByLabelDailyServiceList } from '@/api/sdk.gen';
import type { FctValidatorStakeByEntityDaily, FctValidatorStakeByLabelDaily } from '@/api/types.gen';
import { useNetwork } from '@/hooks/useNetwork';
import type { HolderView } from '@/pages/ethereum/post-quantum/orbit/constants';
import { holderTotals, type HolderTotal } from '@/pages/ethereum/post-quantum/orbit/utils/core';
import { fetchAllPages } from '@/utils/api-pagination';

/** The two roles the entity stake table pairs, so it holds the totals of holders split from one by the other */
const PAIRED = new Set(['organisation', 'operator_organisation']);

/**
 * Each holder's whole active stake on `day`, in and out of the core: by its label for the role counted by, and for a
 * holder split between organisation and operator organisation, by that pair. Split parts of other roles have none.
 */
export function useHolderTotals(view: HolderView, day: string | null): Map<string, HolderTotal> {
  const { currentNetwork } = useNetwork();
  const network = currentNetwork?.name;
  const paired = view.split.length > 0 && view.by !== view.splitBy && PAIRED.has(view.by) && PAIRED.has(view.splitBy);

  const labels = useQuery({
    queryKey: ['pq-orbit', 'label-stake', network, view.by, day],
    queryFn: ({ signal }) =>
      fetchAllPages<FctValidatorStakeByLabelDaily>(
        fctValidatorStakeByLabelDailyServiceList,
        { query: { day_start_date_eq: day ?? '', role_eq: view.by, page_size: 10_000 } },
        'fct_validator_stake_by_label_daily',
        signal
      ),
    enabled: !!network && day !== null,
  });

  const pairs = useQuery({
    queryKey: ['pq-orbit', 'pair-stake', network, day],
    queryFn: ({ signal }) =>
      fetchAllPages<FctValidatorStakeByEntityDaily>(
        fctValidatorStakeByEntityDailyServiceList,
        { query: { day_start_date_eq: day ?? '', page_size: 10_000 } },
        'fct_validator_stake_by_entity_daily',
        signal
      ),
    enabled: !!network && day !== null && paired,
  });

  return useMemo(
    () => holderTotals(labels.data ?? [], paired ? (pairs.data ?? []) : [], view),
    [labels.data, pairs.data, paired, view]
  );
}
