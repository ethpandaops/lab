import type { JSX } from 'react';
import { useNavigate, useSearch } from '@tanstack/react-router';

import { SelectMenu } from '@/components/Forms/SelectMenu';
import { BRIDGE_CHAIN_IDS, BRIDGE_CHAINS, type BridgeChain } from '@/pages/ethereum/bridges/constants';

import type { ChainFilterProps } from './ChainFilter.types';

/** The Bridges chain filter, kept in the `chain` search param so it stays on a shared link */
export function ChainFilter({ chains = BRIDGE_CHAIN_IDS, disabled = false }: ChainFilterProps): JSX.Element {
  const navigate = useNavigate();
  const { chain } = useSearch({ from: '/ethereum/bridges' });
  return (
    <div className="w-48">
      <SelectMenu<BridgeChain | ''>
        label="Chain"
        showLabel
        options={[{ value: '', label: 'All chains' }, ...chains.map(id => ({ value: id, label: BRIDGE_CHAINS[id] }))]}
        value={chain && chains.includes(chain) ? chain : ''}
        onChange={value =>
          navigate({
            to: '.',
            search: prev => ({ ...prev, chain: value || undefined }),
            replace: true,
            resetScroll: false,
          })
        }
        disabled={disabled}
      />
    </div>
  );
}
