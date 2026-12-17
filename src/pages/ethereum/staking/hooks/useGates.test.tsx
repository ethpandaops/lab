import { describe, expect, it, vi } from 'vitest';
import type { JSX, ReactNode } from 'react';

import { NetworkContext } from '@/contexts/NetworkContext';
import type { Network } from '@/hooks/useConfig/useConfig.types';
import { STAKING_PROTOCOLS } from '@/pages/ethereum/staking/constants';
import { renderHook, server, waitFor } from '@/test-utils';
import { gloasNetwork, stakingHandlers, stakingNetwork } from '@/test-utils/handlers';
import { NOW_MS } from '@/test-utils/time';

import { useProtocolGates } from './useGates';

const lido = STAKING_PROTOCOLS.filter(p => p.id === 'lido');

function on(network: Network): (props: { children: ReactNode }) => JSX.Element {
  return function Wrapper({ children }) {
    return (
      <NetworkContext
        value={{ currentNetwork: network, networks: [network], isLoading: false, setCurrentNetwork: vi.fn() }}
      >
        {children}
      </NetworkContext>
    );
  };
}

const lidoRates = async (network: Network): Promise<ReturnType<typeof useProtocolGates>> => {
  const { result } = renderHook(() => useProtocolGates(lido, NOW_MS), { wrapper: on(network) });
  await waitFor(() => expect(result.current.isLoading).toBe(false));
  return result.current;
};

describe('useProtocolGates', () => {
  it('opens once the sources are whole and current and the rebuild reaches the first report', async () => {
    server.use(stakingHandlers.bounds, stakingHandlers.rebuilt);
    expect((await lidoRates(stakingNetwork)).states[0]?.rates).toBe('ready');
  });

  it('stays indexing while the last rebuild ran on a partial source', async () => {
    server.use(stakingHandlers.bounds, stakingHandlers.partialRebuild);
    expect((await lidoRates(stakingNetwork)).states[0]?.rates).toBe('indexing');
  });

  it('stays indexing while the source backfills or trails the chain head', async () => {
    server.use(stakingHandlers.backfilling, stakingHandlers.rebuilt);
    expect((await lidoRates(stakingNetwork)).states[0]?.rates).toBe('indexing');
    server.use(stakingHandlers.behind);
    const { result } = renderHook(() => useProtocolGates(lido, NOW_MS), { wrapper: on(stakingNetwork) });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.states[0]?.rates).toBe('indexing');
  });

  it('has nothing to show off mainnet', async () => {
    server.use(stakingHandlers.bounds, stakingHandlers.rebuilt);
    expect((await lidoRates(gloasNetwork)).states[0]).toEqual({ rates: 'none', flows: 'none' });
  });

  it('reports an error, not an empty network, when the bounds fail', async () => {
    server.use(stakingHandlers.boundsFailure);
    const gates = await lidoRates(stakingNetwork);
    expect(gates.error?.message).toBe('Could not load which tables this network has');
  });
});
