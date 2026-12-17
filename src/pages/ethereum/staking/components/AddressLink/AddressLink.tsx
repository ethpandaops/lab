import type { JSX } from 'react';

import { useNetwork } from '@/hooks/useNetwork';
import { truncateAddress } from '@/utils/ethereum';

import type { AddressLinkProps } from './AddressLink.types';

/** A shortened address or transaction hash, linked to the network's explorer when it has one */
export function AddressLink({ value, kind = 'address' }: AddressLinkProps): JSX.Element {
  const { currentNetwork } = useNetwork();
  const explorer = currentNetwork?.service_urls?.explorer;
  if (!value) return <span className="text-muted">-</span>;
  const text = truncateAddress(value);
  return explorer ? (
    <a
      href={`${explorer}/${kind}/${value}`}
      target="_blank"
      rel="noopener noreferrer"
      title={value}
      className="font-mono text-primary hover:underline"
      onClick={e => e.stopPropagation()}
    >
      {text}
    </a>
  ) : (
    <span className="font-mono" title={value}>
      {text}
    </span>
  );
}
