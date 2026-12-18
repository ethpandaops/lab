import type { JSX } from 'react';
import { Link } from '@tanstack/react-router';
import clsx from 'clsx';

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

/** An entity or operator by its display name, linked to its page; unattributed validators have none */
export function EntityName({ id, group, labels, className }: EntityNameProps): JSX.Element {
  if (group === 'operator' && id !== UNATTRIBUTED) {
    return (
      <Link
        to="/ethereum/entities/operator/$operator"
        params={{ operator: id }}
        className={clsx('hover:underline', className)}
        onClick={event => event.stopPropagation()}
      >
        {labelName(labels, id)}
      </Link>
    );
  }
  return <Entity entity={id} label={labelName(labels, id)} noLink={id === UNATTRIBUTED} className={className} />;
}
