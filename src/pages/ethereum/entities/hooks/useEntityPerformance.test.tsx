import { describe, expect, it, vi } from 'vitest';
import type { JSX, ReactNode } from 'react';

import { NetworkContext } from '@/contexts/NetworkContext';
import { renderHook, server, waitFor } from '@/test-utils';
import { entitiesHandlers, entitiesNetwork } from '@/test-utils/handlers';

import { useEntityPerformance } from './useEntityPerformance';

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

describe('useEntityPerformance', () => {
  it("sums each organisation's operator organisations", async () => {
    server.use(entitiesHandlers.performance);

    const { result } = renderHook(() => useEntityPerformance('24h'), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect([...result.current.entities].map(([entity, c]) => [entity, c.duties, c.attested])).toEqual([
      ['lido', 1800, 1770],
      ['coinbase', 2000, 1985],
    ]);
    expect(result.current.network.duties).toBe(3800);
  });

  it('regroups the same rows by operator organisation, leaving the network as it is', async () => {
    server.use(entitiesHandlers.performance);

    const { result } = renderHook(() => useEntityPerformance('24h', 'operator'), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect([...result.current.entities].map(([operator, c]) => [operator, c.duties, c.attested])).toEqual([
      ['figment', 1500, 1485],
      ['kiln', 800, 780],
      ['coinbase', 1500, 1490],
    ]);
    expect(result.current.network.duties).toBe(3800);
  });
});
