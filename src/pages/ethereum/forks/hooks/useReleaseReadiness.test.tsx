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
      ({ stake }: { stake: StakeCounted }) => useReleaseReadiness(release, REQUIRED_RELEASE_ACTIVATES_AT, stake),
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
    const { result } = renderHook(() => useReleaseReadiness(release, REQUIRED_RELEASE_ACTIVATES_AT, 'all'), {
      wrapper,
      client: impatientClient(),
    });
    await waitFor(() => expect(result.current.error).not.toBeNull());
    expect(result.current.isComplete).toBe(false);
  });

  it('goes by the nodes of the last whole day, or the one before it, and by none older', async () => {
    server.use(handlers.bounds, handlers.blocks);
    const nodesAt = async (days: number): Promise<{ day: string; updated: number } | undefined> => {
      const { result, client } = renderHook(
        () => useReleaseReadiness(release, REQUIRED_RELEASE_ACTIVATES_AT + days * 86400, 'all'),
        { wrapper }
      );
      await waitFor(() => expect(result.current.isLoading).toBe(false));
      await waitFor(() => expect(client.isFetching()).toBe(0));
      return result.current.nodes;
    };
    expect(await nodesAt(0)).toEqual({ day: '2025-12-31', updated: expect.closeTo((0.5 * 176) / 625) });
    expect((await nodesAt(2))?.day).toBe('2026-01-01');
    expect(await nodesAt(3)).toBeUndefined();
  });

  it('keeps the last numbers and moves on to the new day when a tab is left open past midnight', async () => {
    const midnight = Date.parse('2026-01-01T00:00:00Z');
    vi.useFakeTimers({ toFake: ['Date'], now: midnight - 600_000 });
    server.use(handlers.bounds, handlers.blocks);
    const { result } = renderHook(() => useReleaseReadiness(release, midnight / 1000 + 86400, 'all'), {
      wrapper,
      client: impatientClient(),
    });
    await waitFor(() => expect(result.current.nodes?.day).toBe('2025-12-30'));
    server.use(handlers.blocksFailure);
    vi.setSystemTime(midnight + 600_000);
    act(() => void document.dispatchEvent(new Event('visibilitychange')));
    await waitFor(() => expect(result.current.error).not.toBeNull());
    expect(result.current.isComplete).toBe(true);
    expect(result.current.summary.latest.updated).toBeGreaterThan(0);
    vi.useRealTimers();
  });
});
