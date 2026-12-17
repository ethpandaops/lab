import type { JSX } from 'react';
import { useNavigate, useSearch } from '@tanstack/react-router';

import { BRIDGE_CHAIN_IDS, type BridgeChain } from '@/pages/ethereum/bridges/constants';
import { ChainName } from '@/pages/ethereum/bridges/components/ChainName';
import { FilterChips } from '@/pages/ethereum/bridges/components/FilterChips';

import type { ChainFilterProps } from './ChainFilter.types';

/** The Bridges chain filter as chips, kept in the `chain` search param so it carries across tabs and shared links */
export function ChainFilter({ chains = BRIDGE_CHAIN_IDS, disabled = false }: ChainFilterProps): JSX.Element {
  const navigate = useNavigate();
  const { chain } = useSearch({ from: '/ethereum/bridges' });
  return (
    <FilterChips<BridgeChain>
      label="Chain"
      allLabel="All chains"
      options={chains.map(id => ({ value: id, label: <ChainName chain={id} /> }))}
      selected={chain && chains.includes(chain) ? [chain] : []}
      onChange={([value]) =>
        navigate({ to: '.', search: prev => ({ ...prev, chain: value }), replace: true, resetScroll: false })
      }
      disabled={disabled}
    />
  );
}
