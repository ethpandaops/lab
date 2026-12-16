import { describe, expect, it, vi } from 'vitest';
import type { JSX, ReactNode } from 'react';
import { NetworkContext } from '@/contexts/NetworkContext';
import { getBoundsQueryKey } from '@/lab-api/@tanstack/react-query.gen';
import { act, renderHook, server, waitFor } from '@/test-utils';
import { gloasHandlers, gloasNetwork } from '@/test-utils/handlers';
import { createQueryClient } from '@/utils/query-client';
import { outcomeAt, usePayloadOutcomes } from './usePayloadOutcomes';

function wrapper({ children }: { children: ReactNode }): JSX.Element {
  return (
    <NetworkContext
      value={{ currentNetwork: gloasNetwork, networks: [gloasNetwork], isLoading: false, setCurrentNetwork: vi.fn() }}
    >
      {children}
    </NetworkContext>
  );
}

describe('usePayloadOutcomes', () => {
  it('reads nothing on a network without the outcome table', async () => {
    server.use(gloasHandlers.noTables, gloasHandlers.failure);
    const client = createQueryClient({ retry: false });
    const { result } = renderHook(() => usePayloadOutcomes(64, 32), { wrapper, client });
    await waitFor(() =>
      expect(client.getQueryState(getBoundsQueryKey({ path: { network: 'hoodi' } }))?.status).toBe('success')
    );
    expect(result.current.state).toBe('missing');
    expect(client.getQueryCache().findAll({ predicate: query => query.state.fetchStatus !== 'idle' })).toHaveLength(0);
  });

  it("keeps each slot's newest version and marks slots past the table pending", async () => {
    server.use(gloasHandlers.bounds, gloasHandlers.outcomes);
    const { result } = renderHook(() => usePayloadOutcomes(64, 64), { wrapper });
    await waitFor(() => expect(result.current.state).toBe('ready'));
    expect(outcomeAt(result.current, 65)).toBe('Full');
    expect(outcomeAt(result.current, 64)).toBe('Empty');
    expect(outcomeAt(result.current, 96)).toBe('Unknown');
    expect(outcomeAt(result.current, 112)).toBe('Pending');
  });

  it('keeps slots the loaded rows do not cover pending while the table advances', async () => {
    server.use(gloasHandlers.bounds, gloasHandlers.outcomes);
    const client = createQueryClient({ retry: false });
    const { result } = renderHook(() => usePayloadOutcomes(96, 32), { wrapper, client });
    await waitFor(() => expect(result.current.state).toBe('ready'));
    expect(outcomeAt(result.current, 111)).toBe('Full');

    server.use(gloasHandlers.boundsAdvanced, gloasHandlers.pending);
    await act(() => client.refetchQueries({ queryKey: getBoundsQueryKey({ path: { network: 'hoodi' } }) }));
    await waitFor(() => expect(client.isFetching({ queryKey: [{ _id: 'fctSlotPayloadOutcomeServiceList' }] })).toBe(1));
    expect(outcomeAt(result.current, 111)).toBe('Full');
    expect(outcomeAt(result.current, 112)).toBe('Pending');
  });
});
