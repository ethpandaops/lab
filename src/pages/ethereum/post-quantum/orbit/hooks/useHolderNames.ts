import { useMemo } from 'react';

import type { EntityGroup } from '@/pages/ethereum/entities/constants';
import { useValidatorLabels } from '@/pages/ethereum/entities/hooks/useValidatorLabels';
import { labelName, UNATTRIBUTED } from '@/pages/ethereum/entities/utils/labels';
import type { HolderView, Role } from '@/pages/ethereum/post-quantum/orbit/constants';
import { parseHolder } from '@/pages/ethereum/post-quantum/orbit/utils/core';

/** The page each role's holders open, for the roles that have one */
const ROLE_PAGES: Partial<Record<Role, EntityGroup>> = { organisation: 'entity', operator_organisation: 'operator' };

export interface HolderNames {
  /** A holder's display name: "Unattributed" for validators without a label, "P2P.org (Lido)" for a split holder */
  name: (key: string) => string;
  /** An organisation's display name, whatever the page counts by */
  organisation: (id: string) => string;
  /** The entity or operator page a holder opens, or null when its role has none or it is unattributed */
  page: (key: string) => { group: EntityGroup; id: string } | null;
}

/** Display names and pages of the core's holders, as `view` counts them */
export function useHolderNames(view: HolderView): HolderNames {
  const { labels: byLabels } = useValidatorLabels(view.by);
  const { labels: splitLabels } = useValidatorLabels(view.splitBy);
  const { labels: organisations } = useValidatorLabels('organisation');
  return useMemo(
    () => ({
      name: key => {
        const { id, parent } = parseHolder(key);
        return parent === null
          ? labelName(byLabels, id)
          : `${labelName(splitLabels, id)} (${labelName(byLabels, parent)})`;
      },
      organisation: id => labelName(organisations, id),
      page: key => {
        const { id, parent } = parseHolder(key);
        const group = ROLE_PAGES[parent === null ? view.by : view.splitBy];
        return group && id !== UNATTRIBUTED ? { group, id } : null;
      },
    }),
    [byLabels, splitLabels, organisations, view.by, view.splitBy]
  );
}
