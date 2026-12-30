import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { JSX, ReactNode } from 'react';
import { NetworkContext } from '@/contexts/NetworkContext';
import { act, renderHook, server, waitFor } from '@/test-utils';
import {
  REQUIRED_RELEASE_ACTIVATES_AT,
  REQUIRED_RELEASE_SINCE,
  requiredReleasesHandlers as handlers,
  requiredReleasesNetwork,
} from '@/test-utils/handlers';
import { getRequiredReleases, type StakeCounted } from '@/pages/ethereum/forks/utils/required-releases';
import { createQueryClient } from '@/utils/query-client';
import { useReleaseReadiness } from './useReleaseReadiness';

const release = { ...getRequiredReleases(requiredReleasesNetwork)[0]!, since: REQUIRED_RELEASE_SINCE };

function wrapper({ children }: { children: ReactNode }): JSX.Element {
  return (
    <NetworkContext
      value={{
        currentNetwork: requiredReleasesNetwork,
        networks: [requiredReleasesNetwork],
        isLoading: false,
        setCurrentNetwork: vi.fn(),
      }}
    >
      {children}
    </NetworkContext>
  );
}

/** A client that retries at once, so a failure settles within a test */
const impatientClient = (): ReturnType<typeof createQueryClient> => createQueryClient({ retryDelay: 0 });

describe('useReleaseReadiness', () => {
  beforeEach(() => server.use(handlers.nodes));

  it('keeps the last complete numbers when a refresh fails', async () => {
    server.use(handlers.bounds, handlers.blocks);
    const { result, client, rerender } = renderHook(
      ({ stake }: { stake: StakeCounted }) =>
        useReleaseReadiness(release, REQUIRED_RELEASE_ACTIVATES_AT, 'blocks', stake),
      { wrapper, client: impatientClient(), initialProps: { stake: 'all' } }
    );
    await waitFor(() => expect(result.current.isComplete).toBe(true));
    const { summary } = result.current;
    expect(summary.latest).toEqual({ updated: 226, unknown: 425, old: 449 });

    server.use(handlers.blocksFailure);
    act(() => void client.resetQueries({ queryKey: ['client-pages'] }));
    await waitFor(() => expect(result.current.error).not.toBeNull());
    expect(result.current.isComplete).toBe(true);
    expect(result.current.summary).toBe(summary);
    // The other stake is worked out from the same numbers, so it stays up too
    rerender({ stake: 'known' });
    expect(result.current.isComplete).toBe(true);
    expect(result.current.summary.latest).toEqual({ updated: 226, unknown: 0, old: 449 });
  });

  it('has no complete numbers when the first load fails', async () => {
    server.use(handlers.bounds, handlers.blocksFailure);
    const { result } = renderHook(() => useReleaseReadiness(release, REQUIRED_RELEASE_ACTIVATES_AT, 'blocks', 'all'), {
      wrapper,
      client: impatientClient(),
    });
    await waitFor(() => expect(result.current.error).not.toBeNull());
    expect(result.current.isComplete).toBe(false);
  });

  it('counts nodes on the last whole day before activation, and the change since the day before', async () => {
    server.use(handlers.bounds, handlers.blocks, handlers.nodes);
    const { result } = renderHook(() => useReleaseReadiness(release, REQUIRED_RELEASE_ACTIVATES_AT, 'nodes', 'all'), {
      wrapper,
    });
    await waitFor(() => expect(result.current.isComplete).toBe(true));
    expect(result.current.summary.trend.map(({ time }) => new Date(time * 1000).toISOString().slice(0, 10))).toEqual([
      '2025-12-30',
      '2025-12-31',
    ]);
    expect(result.current.gained).toBeCloseTo((0.5 * 176) / 625);
    expect(result.current.unnamedShare).toBeCloseTo(525 / 1150);
  });

  it('counts blocks without an error while nodes fail in the background, and says so once nodes are asked for', async () => {
    server.use(handlers.bounds, handlers.blocks, handlers.nodesFailure);
    const { result, rerender } = renderHook(
      ({ view }: { view: 'blocks' | 'nodes' }) =>
        useReleaseReadiness(release, REQUIRED_RELEASE_ACTIVATES_AT, view, 'all'),
      { wrapper, client: impatientClient(), initialProps: { view: 'blocks' } }
    );
    await waitFor(() => expect(result.current.isComplete).toBe(true));
    expect(result.current.error).toBeNull();
    rerender({ view: 'nodes' });
    await waitFor(() => expect(result.current.error).not.toBeNull());
  });
});
