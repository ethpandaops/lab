import type { JSX } from 'react';
import { Link } from '@tanstack/react-router';
import { ArrowTopRightOnSquareIcon } from '@heroicons/react/16/solid';

import type { DimValidatorLabel } from '@/api/types.gen';
import { Badge } from '@/components/Elements/Badge';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';
import { useNetwork } from '@/hooks/useNetwork';
import { STAKING_NETWORK, stakingProtocolOf } from '@/pages/ethereum/staking/constants';

import type { EntityGroup } from '@/pages/ethereum/entities/constants';
import { useEntityPrincipals, useValidatorLabels } from '@/pages/ethereum/entities/hooks';
import { labelName } from '@/pages/ethereum/entities/utils/labels';

const linkClassName = 'group inline-flex max-w-full min-w-0';
const badgeClassName = 'text-primary! group-hover:bg-tag-gray-hover';

/** A website's host without "www.", or the URL itself when it does not parse */
function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

export interface EntityLinksProps {
  /** The organisation, for its liquid staking protocol; none on an operator page */
  entity?: string;
  label?: DimValidatorLabel;
  /** The page of the same name under the other grouping, when there is one */
  counterpart?: { group: EntityGroup; id: string };
}

/**
 * The organisation's website, its liquid staking protocol's tab and its page as an operator or entity, as small links
 * beside its name; nothing when it has none of them.
 */
export function EntityLinks({ entity, label, counterpart }: EntityLinksProps): JSX.Element | null {
  const { currentNetwork } = useNetwork();
  const protocol = entity && currentNetwork?.name === STAKING_NETWORK ? stakingProtocolOf(entity) : undefined;
  if (!label?.url && !protocol && !counterpart) return null;
  return (
    <span className="flex max-w-full min-w-0 flex-wrap items-center gap-1.5">
      {label?.url && (
        <a href={label.url} target="_blank" rel="noopener noreferrer" title={label.url} className={linkClassName}>
          <Badge size="small" variant="flat" className={`max-w-full gap-x-1 ${badgeClassName}`}>
            <span className="truncate">{hostOf(label.url)}</span>
            <ArrowTopRightOnSquareIcon aria-hidden="true" className="size-3 shrink-0" />
          </Badge>
        </a>
      )}
      {protocol && (
        <Link to="/ethereum/staking" search={{ tab: protocol.id }} className={linkClassName}>
          <Badge size="small" variant="flat" className={badgeClassName}>
            {protocol.token} staking
          </Badge>
        </Link>
      )}
      {counterpart?.group === 'operator' && (
        <Link
          to="/ethereum/entities/operator/$operator"
          params={{ operator: counterpart.id }}
          search={{}}
          className={linkClassName}
        >
          <Badge size="small" variant="flat" className={badgeClassName}>
            As operator
          </Badge>
        </Link>
      )}
      {counterpart?.group === 'entity' && (
        <Link to="/ethereum/entities/$entity" params={{ entity: counterpart.id }} search={{}} className={linkClassName}>
          <Badge size="small" variant="flat" className={badgeClassName}>
            As entity
          </Badge>
        </Link>
      )}
    </span>
  );
}

/** Labels' display names in alphabetical order, joined into one list */
function names(ids: string[], labels: ReadonlyMap<string, DimValidatorLabel>): string {
  return ids
    .map(id => labelName(labels, id))
    .sort((a, b) => a.localeCompare(b))
    .join(', ');
}

/**
 * Whose ETH the organisation stakes and who holds the withdrawal addresses, where Stakalytics names someone, on one
 * line; nothing for most organisations.
 */
export function EntityPrincipals({ entity }: { entity: string }): JSX.Element | null {
  const { principals, custodians, isLoading, error } = useEntityPrincipals(entity);
  const principalNames = useValidatorLabels('principal', principals);
  const custodianNames = useValidatorLabels('custodian', custodians);

  if (isLoading) return <LoadingContainer className="mt-4 h-6 w-48 rounded-xs" />;
  if (error) return <p className="mt-4 text-xs/5 text-muted">Principals and custodians unavailable</p>;
  if (principals.length === 0 && custodians.length === 0) return null;
  const roles = [
    { term: principals.length === 1 ? 'Principal' : 'Principals', value: names(principals, principalNames.labels) },
    { term: custodians.length === 1 ? 'Custodian' : 'Custodians', value: names(custodians, custodianNames.labels) },
  ].filter(role => role.value);
  return (
    <dl className="mt-4 flex flex-wrap gap-x-6 gap-y-1 text-sm/6">
      {roles.map(role => (
        <div key={role.term} className="flex gap-1.5">
          <dt className="text-muted">{role.term}</dt>
          <dd className="text-foreground">{role.value}</dd>
        </div>
      ))}
    </dl>
  );
}
