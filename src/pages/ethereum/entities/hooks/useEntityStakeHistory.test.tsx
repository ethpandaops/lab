import { describe, expect, it, vi } from 'vitest';
import type { JSX, ReactNode } from 'react';

import { NetworkContext } from '@/contexts/NetworkContext';
import { renderHook, server, waitFor } from '@/test-utils';
import { entitiesHandlers, entitiesNetwork } from '@/test-utils/handlers';

import { useEntityLatestStake } from './useEntityStakeHistory';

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

describe('useEntityLatestStake', () => {
  it("splits an entity's newest day by the operators running its keys", async () => {
    server.use(entitiesHandlers.latestDay, entitiesHandlers.stake);

    const { result } = renderHook(() => useEntityLatestStake('lido'), { wrapper });
    await waitFor(() => expect(result.current.latest).toBeDefined());

    expect(result.current.latest?.validators).toBe(200);
    expect(result.current.split).toEqual([
      { id: 'figment', validators: 110, stakeEth: 3_520 },
      { id: 'kiln', validators: 90, stakeEth: 2_880 },
    ]);
  });

  it("totals an operator's keys across entities and splits them by whose they are", async () => {
    server.use(entitiesHandlers.latestDay, entitiesHandlers.stake);

    const { result } = renderHook(() => useEntityLatestStake('figment', 'operator'), { wrapper });
    await waitFor(() => expect(result.current.latest).toBeDefined());

    expect(result.current.latest?.validators).toBe(160);
    expect(result.current.latest?.stakeEth).toBe(5_120);
    expect(result.current.split).toEqual([
      { id: 'lido', validators: 110, stakeEth: 3_520 },
      { id: 'coinbase', validators: 50, stakeEth: 1_600 },
    ]);
  });

  it('keeps the entity and the operator of one name apart in a shared cache', async () => {
    server.use(entitiesHandlers.latestDay, entitiesHandlers.stake);

    const { result } = renderHook(
      () => ({ entity: useEntityLatestStake('coinbase'), operator: useEntityLatestStake('coinbase', 'operator') }),
      { wrapper }
    );
    await waitFor(() => expect(result.current.operator.latest).toBeDefined());
    await waitFor(() => expect(result.current.entity.latest).toBeDefined());

    expect(result.current.entity.latest?.validators).toBe(200);
    expect(result.current.operator.latest?.validators).toBe(150);
  });
});
