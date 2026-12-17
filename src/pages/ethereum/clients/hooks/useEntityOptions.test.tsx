import { describe, expect, it, vi } from 'vitest';
import type { JSX, ReactNode } from 'react';

import { NetworkContext } from '@/contexts/NetworkContext';
import { renderHook, server, waitFor } from '@/test-utils';
import { entitiesHandlers, entitiesNetwork } from '@/test-utils/handlers';

import { useEntityOptions } from './useEntityOptions';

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

describe('useEntityOptions', () => {
  it('offers named organisations by display name and validator count, without whale clusters or unknown', async () => {
    server.use(entitiesHandlers.labels);

    const { result } = renderHook(() => useEntityOptions(), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.options).toEqual([
      { entity: 'lido', label: 'Lido', validators: 300 },
      { entity: 'coinbase', label: 'Coinbase', validators: 200 },
      { entity: 'bitmine', label: 'BitMine', validators: 50 },
    ]);
  });

  it('offers nothing while the labels fail to load', async () => {
    server.use(entitiesHandlers.failure);

    const { result } = renderHook(() => useEntityOptions(), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.options).toEqual([]);
  });
});
