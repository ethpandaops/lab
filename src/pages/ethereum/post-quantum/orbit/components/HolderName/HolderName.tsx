import type { JSX } from 'react';
import { Link } from '@tanstack/react-router';
import clsx from 'clsx';

import { Entity } from '@/components/Ethereum/Entity';

import type { HolderNameProps } from './HolderName.types';

/** A holder of core seats by its display name, linked to its entity or operator page when it has one */
export function HolderName({ id, names, className }: HolderNameProps): JSX.Element {
  const page = names.page(id);
  const label = names.name(id);
  if (page?.group === 'operator') {
    return (
      <Link
        to="/ethereum/entities/operator/$operator"
        params={{ operator: page.id }}
        className={clsx('hover:underline', className)}
        onClick={event => event.stopPropagation()}
      >
        {label}
      </Link>
    );
  }
  return <Entity entity={page?.id ?? id} label={label} noLink={!page} className={className} />;
}
