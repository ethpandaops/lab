import { describe, expect, it, vi } from 'vitest';
import { http, HttpResponse } from 'msw';
import type { JSX, ReactNode } from 'react';

import { NetworkContext } from '@/contexts/NetworkContext';
import { renderHook, server, waitFor } from '@/test-utils';
import { entitiesHandlers, entitiesNetwork } from '@/test-utils/handlers';
import { createQueryClient } from '@/utils/query-client';

import { useEntityLookup } from './useEntityLookup';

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

describe('useEntityLookup', () => {
  it.each([
    ['a41_lido', 'lido'],
    ['allnodes_lido', 'lido'],
    ['BitMine', 'bitmine'],
  ])('sends the retired name %s to %s', async (name, organisation) => {
    server.use(entitiesHandlers.labels, entitiesHandlers.aliases);

    const { result } = renderHook(() => useEntityLookup(name), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.redirectTo).toBe(organisation);
    expect(result.current.label).toBeUndefined();
  });

  it('never redirects an operator page, even after an entity page cached a redirect for its name', async () => {
    server.use(entitiesHandlers.labels, entitiesHandlers.aliases);

    const entity = renderHook(() => useEntityLookup('a41_lido'), { wrapper });
    await waitFor(() => expect(entity.result.current.redirectTo).toBe('lido'));

    const { result } = renderHook(() => useEntityLookup('a41_lido', 'operator'), { wrapper, client: entity.client });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.redirectTo).toBeUndefined();
    expect(result.current.whaleMatches).toEqual([]);
  });

  it('sends a retired short whale name to the whale label that starts with it', async () => {
    server.use(entitiesHandlers.labels, entitiesHandlers.aliases);

    const { result } = renderHook(() => useEntityLookup('whale_0x00000000219a'), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.redirectTo).toBe('whale_0x00000000219ab540356cbb839cbe05303d7705fa');
  });

  it('lists every whale a retired short whale name matches, without picking one', async () => {
    const whales = ['whale_0x9212aa', 'whale_0x9212bb'].map(label => ({
      role: 'organisation',
      label,
      display_name: label,
    }));
    server.use(
      entitiesHandlers.aliases,
      http.get('*/dim_validator_label', ({ request }) =>
        HttpResponse.json({
          dim_validator_label: new URL(request.url).searchParams.has('label_like') ? whales : [],
        })
      )
    );

    const { result } = renderHook(() => useEntityLookup('whale_0x9212'), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.redirectTo).toBeUndefined();
    expect(result.current.whaleMatches.map(match => match.label)).toEqual(['whale_0x9212aa', 'whale_0x9212bb']);
  });

  it('keeps a current organisation without asking for an alias', async () => {
    const aliasRequests = vi.fn();
    server.use(
      entitiesHandlers.labels,
      http.get('*/dim_entity_alias', () => {
        aliasRequests();
        return HttpResponse.json({ dim_entity_alias: [] });
      })
    );

    const { result } = renderHook(() => useEntityLookup('bitmine'), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.label?.display_name).toBe('BitMine');
    expect(result.current.redirectTo).toBeUndefined();
    expect(aliasRequests).not.toHaveBeenCalled();
  });

  it('stops loading when the labels fail, although the app keeps retrying', async () => {
    server.use(entitiesHandlers.failure);

    const { result } = renderHook(() => useEntityLookup('lido'), {
      wrapper,
      client: createQueryClient({ retry: Infinity, retryDelay: 0 }),
    });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.label).toBeUndefined();
    expect(result.current.redirectTo).toBeUndefined();
  });

  it('leaves a name neither table knows as it is', async () => {
    server.use(entitiesHandlers.labels, entitiesHandlers.aliases);

    const { result } = renderHook(() => useEntityLookup('nobody'), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.redirectTo).toBeUndefined();
    expect(result.current.label).toBeUndefined();
  });
});
