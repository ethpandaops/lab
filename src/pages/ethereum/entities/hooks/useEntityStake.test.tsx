import { describe, expect, it, vi } from 'vitest';
import type { JSX, ReactNode } from 'react';

import { NetworkContext } from '@/contexts/NetworkContext';
import { renderHook, server, waitFor } from '@/test-utils';
import { entitiesHandlers, entitiesNetwork } from '@/test-utils/handlers';

import { useEntityStake } from './useEntityStake';

function wrapper({ children }: { children: ReactNode }): JSX.Element {
  return (
    <NetworkContext
      value={{
        currentNetwork: entitiesNetwork,
        setCurrentNetwork: vi.fn(),
        networks: [entitiesNetwork],
        isLoading: false,
      }}
    >
      {children}
    </NetworkContext>
  );
}

describe('useEntityStake', () => {
  it("sums each organisation's operator organisations", async () => {
    server.use(entitiesHandlers.latestDay, entitiesHandlers.stake);

    const { result } = renderHook(() => useEntityStake('24h'), { wrapper });
    await waitFor(() => expect(result.current.entities).toHaveLength(3));

    expect(result.current.entities.map(e => [e.entity, e.validators, e.stakeEth, e.startEth])).toEqual([
      ['unknown', 400, 12_800, 0],
      ['lido', 200, 6_400, 6_080],
      ['coinbase', 200, 6_400, 6_400],
    ]);
    expect(result.current.entities.find(e => e.entity === 'lido')?.compoundingEth).toBe(320);
  });

  it('regroups the same rows by operator organisation, across entities', async () => {
    server.use(entitiesHandlers.latestDay, entitiesHandlers.stake);

    const { result } = renderHook(() => useEntityStake('24h', true, 'operator'), { wrapper });
    await waitFor(() => expect(result.current.entities).toHaveLength(4));

    expect(result.current.entities.map(e => [e.entity, e.validators, e.stakeEth, e.changeEth])).toEqual([
      ['unknown', 400, 12_800, 12_800],
      ['figment', 160, 5_120, 2_240],
      ['coinbase', 150, 4_800, -1_600],
      ['kiln', 90, 2_880, -320],
    ]);
    expect(result.current.totalStakeEth).toBe(25_600);
  });
});
