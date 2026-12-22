import type { JSX, ReactNode } from 'react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { NetworkContext } from '@/contexts/NetworkContext';
import type { Network } from '@/hooks/useConfig';
import { renderHook, server, waitFor } from '@/test-utils';
import { gloasNetwork } from '@/test-utils/handlers';
import { BASE_URL, PATH_PREFIX } from '@/utils/api-config';
import { useBlockSlot } from './useBlockSlot';
import { useIsGlamsterdamBlock } from './useIsGlamsterdamBlock';

/** Block 1000 + n is in slot n, and gloasNetwork forks at slot 64 */
const blocks = http.get(`${BASE_URL}${PATH_PREFIX}/int_execution_block_by_date`, ({ request }) => {
  const block = Number(new URL(request.url).searchParams.get('block_number_eq') ?? 1100);
  const block_date_time = (gloasNetwork.genesis_time + (block - 1000) * 12) * 1_000_000;
  return HttpResponse.json({ int_execution_block_by_date: [{ block_number: block, block_date_time }] });
});

const within = (currentNetwork: Network) =>
  function Wrapper({ children }: { children: ReactNode }): JSX.Element {
    return (
      <NetworkContext
        value={{ currentNetwork, setCurrentNetwork: vi.fn(), networks: [currentNetwork], isLoading: false }}
      >
        {children}
      </NetworkContext>
    );
  };

const useBoth = (block: number): { slot?: number; isGlamsterdam: boolean } => ({
  slot: useBlockSlot(block),
  isGlamsterdam: useIsGlamsterdamBlock(block),
});

describe('useIsGlamsterdamBlock', () => {
  it.each([
    { name: 'the last block before the fork', block: 1063, network: gloasNetwork, isGlamsterdam: false },
    { name: 'the first block of the fork', block: 1064, network: gloasNetwork, isGlamsterdam: true },
    {
      name: 'a network with no fork date',
      block: 1064,
      network: { ...gloasNetwork, forks: { consensus: {} } },
      isGlamsterdam: false,
    },
  ])('is $isGlamsterdam for $name', async ({ block, network, isGlamsterdam }) => {
    server.use(blocks);
    const { result } = renderHook(() => useBoth(block), { wrapper: within(network) });

    await waitFor(() => expect(result.current).toEqual({ slot: block - 1000, isGlamsterdam }));
  });
});
