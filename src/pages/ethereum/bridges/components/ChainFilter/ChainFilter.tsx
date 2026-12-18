import type { JSX } from 'react';
import { useNavigate, useSearch } from '@tanstack/react-router';

import { BRIDGE_CHAIN_IDS, type BridgeChain } from '@/pages/ethereum/bridges/constants';
import { ChainName } from '@/pages/ethereum/bridges/components/ChainName';
import { FilterChips } from '@/pages/ethereum/bridges/components/FilterChips';
import { parseChains } from '@/pages/ethereum/bridges/utils/bridges';

import type { ChainFilterProps } from './ChainFilter.types';

/**
 * The Bridges chain filter as chips, every chain picked by default and each toggling on its own, kept in the `chain`
 * search param so it carries across tabs and shared links. Chains a tab doesn't offer keep their state for the others;
 * turning off the last chain a tab offers picks every chain again.
 */
export function ChainFilter({ chains = BRIDGE_CHAIN_IDS, disabled = false }: ChainFilterProps): JSX.Element {
  const navigate = useNavigate();
  const { chain } = useSearch({ from: '/ethereum/bridges' });
  const picked = parseChains(chain) ?? BRIDGE_CHAIN_IDS;
  const shown = chains.filter(id => picked.includes(id));
  const pick = (next: BridgeChain[]): string | undefined => {
    if (!next.length) return undefined;
    const kept = BRIDGE_CHAIN_IDS.filter(id => next.includes(id) || (picked.includes(id) && !chains.includes(id)));
    return kept.length < BRIDGE_CHAIN_IDS.length ? kept.join(',') : undefined;
  };
  return (
    <FilterChips<BridgeChain>
      label="Chains"
      allLabel="All chains"
      options={chains.map(id => ({ value: id, label: <ChainName chain={id} /> }))}
      selected={shown.length ? shown : chains}
      onChange={next =>
        navigate({ to: '.', search: prev => ({ ...prev, chain: pick(next) }), replace: true, resetScroll: false })
      }
      disabled={disabled}
    />
  );
}
