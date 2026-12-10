import type { JSX } from 'react';
import { Link } from '@tanstack/react-router';

import type { DimContractOwner } from '@/api/types.gen';

/**
 * A transaction recipient as its known owner or contract name over the shortened address, linked to its contract
 * page. An empty address is a contract creation.
 */
export function RecipientCell({ address, owner }: { address: string; owner?: DimContractOwner }): JSX.Element {
  if (!address) return <span className="text-muted">Contract creation</span>;
  const name = owner?.account_owner || owner?.contract_name;
  return (
    <Link
      to="/ethereum/contracts/$address"
      params={{ address }}
      className="flex flex-col hover:text-primary"
      onClick={event => event.stopPropagation()}
    >
      {name && <span className="text-foreground">{name}</span>}
      <span className="font-mono text-xs text-muted">{`${address.slice(0, 10)}…${address.slice(-8)}`}</span>
    </Link>
  );
}
