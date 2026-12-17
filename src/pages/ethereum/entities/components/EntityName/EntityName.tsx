import type { JSX } from 'react';

import type { DimValidatorLabel } from '@/api/types.gen';
import { Entity } from '@/components/Ethereum/Entity';

import type { EntityGroup } from '@/pages/ethereum/entities/constants';
import { labelName, UNATTRIBUTED } from '@/pages/ethereum/entities/utils/labels';

export interface EntityNameProps {
  /** Organisation, or operator organisation when grouped by operator */
  id: string;
  group: EntityGroup;
  labels: ReadonlyMap<string, DimValidatorLabel>;
  className?: string;
}

/**
 * An entity or operator by its display name. Entities link to their page; operators and unattributed validators have
 * none.
 */
export function EntityName({ id, group, labels, className }: EntityNameProps): JSX.Element {
  return (
    <Entity
      entity={id}
      label={labelName(labels, id)}
      noLink={group === 'operator' || id === UNATTRIBUTED}
      className={className}
    />
  );
}
