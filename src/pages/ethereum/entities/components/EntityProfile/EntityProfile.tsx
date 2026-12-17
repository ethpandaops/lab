import type { JSX, ReactNode } from 'react';
import { Link } from '@tanstack/react-router';

import type { DimValidatorLabel } from '@/api/types.gen';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';
import { useNetwork } from '@/hooks/useNetwork';
import { STAKING_NETWORK, stakingProtocolOf } from '@/pages/ethereum/staking/constants';

import { useEntityPrincipals, useValidatorLabels } from '@/pages/ethereum/entities/hooks';
import { labelName } from '@/pages/ethereum/entities/utils/labels';

export interface EntityProfileProps {
  /** The organisation */
  entity: string;
  /** Its organisation label, when it has one */
  label?: DimValidatorLabel;
}

/** Where a label comes from, in plain words */
const SOURCE_NAMES: Readonly<Record<string, string>> = {
  stakalytics: 'Stakalytics',
  rocketpool: 'Rocket Pool registry',
  cartographoor: 'Testnet node names',
  dora: 'Dora validator names',
  address_seed: 'Known withdrawal addresses',
  address_match: 'Matching withdrawal addresses',
  whale_cluster: 'Shared withdrawal address',
};

/** How a label is known, in plain words */
const BASIS_NAMES: Readonly<Record<string, string>> = {
  derived: 'Derived from onchain data',
  asserted: 'Stated',
  inferred: 'Inferred',
  legacy: 'Earlier label list',
};

/** Term and definition in the profile grid */
function Fact({ term, children }: { term: string; children: ReactNode }): JSX.Element {
  return (
    <div className="min-w-0">
      <dt className="text-xs/5 text-muted">{term}</dt>
      <dd className="text-sm/6 wrap-break-word text-foreground">{children}</dd>
    </div>
  );
}

/** Each name on its own line */
function Names({ ids, labels }: { ids: string[]; labels: ReadonlyMap<string, DimValidatorLabel> }): JSX.Element {
  return (
    <ul>
      {ids.map(id => (
        <li key={id}>{labelName(labels, id)}</li>
      ))}
    </ul>
  );
}

/**
 * Where an organisation's label comes from and how it is known, its website and liquid staking protocol page, and whose
 * ETH it stakes or holds where Stakalytics names someone.
 */
export function EntityProfile({ entity, label }: EntityProfileProps): JSX.Element | null {
  const { principals, custodians, isLoading, error } = useEntityPrincipals(entity);
  const principalNames = useValidatorLabels('principal', principals);
  const custodianNames = useValidatorLabels('custodian', custodians);
  const { currentNetwork } = useNetwork();
  const protocol = currentNetwork?.name === STAKING_NETWORK ? stakingProtocolOf(entity) : undefined;
  const hasFacts =
    !!(label?.source || label?.basis || label?.url || protocol) ||
    isLoading ||
    !!error ||
    principals.length > 0 ||
    custodians.length > 0;
  if (!hasFacts) return null;

  return (
    <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-3 border-t border-border pt-4 md:grid-cols-4">
      {label?.source && <Fact term="Source">{SOURCE_NAMES[label.source] ?? label.source}</Fact>}
      {label?.basis && <Fact term="Basis">{BASIS_NAMES[label.basis] ?? label.basis}</Fact>}
      {label?.url && (
        <Fact term="Website">
          <a href={label.url} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
            {label.url.replace(/^https?:\/\//, '').replace(/\/$/, '')}
          </a>
        </Fact>
      )}
      {protocol && (
        <Fact term="Staking protocol">
          <Link
            to="/ethereum/staking/$protocol"
            params={{ protocol: protocol.id }}
            className="text-primary hover:underline"
          >
            {protocol.name}
          </Link>
        </Fact>
      )}
      {isLoading && (
        <Fact term="Principal">
          <LoadingContainer className="h-6 w-24 rounded-xs" />
        </Fact>
      )}
      {error && (
        <Fact term="Principal">
          <span className="text-muted">Unavailable</span>
        </Fact>
      )}
      {principals.length > 0 && (
        <Fact term={principals.length === 1 ? 'Principal' : 'Principals'}>
          <Names ids={principals} labels={principalNames.labels} />
        </Fact>
      )}
      {custodians.length > 0 && (
        <Fact term={custodians.length === 1 ? 'Custodian' : 'Custodians'}>
          <Names ids={custodians} labels={custodianNames.labels} />
        </Fact>
      )}
    </dl>
  );
}
