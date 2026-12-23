import { useMemo } from 'react';

import { useValidatorLabels } from '@/pages/ethereum/entities/hooks/useValidatorLabels';
import { labelName, UNATTRIBUTED } from '@/pages/ethereum/entities/utils/labels';
import type { HolderNames } from '@/pages/ethereum/pqai/orbit/hooks/useHolderNames';
import type { CountBy } from '@/pages/ethereum/pqai/simulator/utils/owners';

/** Whether an id is one of Lido's node operators, which only count on their own when Lido is split */
const isNodeOperator = (id: string): boolean => id.startsWith('lido/');

/** Display names and pages of holders counted by `by`, and of whoever decides on merging */
export function useStakerNames(by: CountBy, splitLido: boolean): HolderNames {
  const { labels: organisations } = useValidatorLabels('organisation');
  const { labels: principals } = useValidatorLabels('principal');
  const { labels: companies } = useValidatorLabels('operator_organisation');
  const { labels: nodeOperators } = useValidatorLabels('operator', splitLido ? undefined : []);
  return useMemo(() => {
    const staker = (id: string): string => {
      if (isNodeOperator(id)) return `${labelName(nodeOperators, id)} (Lido)`;
      return labelName(organisations.has(id) ? organisations : principals, id);
    };
    return {
      name: id => {
        if (by === 'operator_organisation') return labelName(companies, id);
        return by === 'owner' && id === UNATTRIBUTED ? 'No known owner' : staker(id);
      },
      organisation: staker,
      page: id => {
        if (id === UNATTRIBUTED) return null;
        if (by === 'operator_organisation') return { group: 'operator', id };
        return organisations.has(id) ? { group: 'entity', id } : null;
      },
    };
  }, [by, organisations, principals, companies, nodeOperators]);
}
