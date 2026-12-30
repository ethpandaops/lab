import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useState, type JSX, type ReactNode } from 'react';
import { NetworkContext } from '@/contexts/NetworkContext';
import { fireEvent, render, screen, server, waitFor } from '@/test-utils';
import {
  REQUIRED_RELEASE_ACTIVATES_AT,
  REQUIRED_RELEASE_SINCE,
  requiredReleasesHandlers as handlers,
  requiredReleasesNetwork,
} from '@/test-utils/handlers';
import { getRequiredReleases, type StakeCounted } from '@/pages/ethereum/forks/utils/required-releases';
import { createQueryClient } from '@/utils/query-client';
import { ReleaseReadiness } from './ReleaseReadiness';
import type { ReadinessView } from './ReleaseReadiness.types';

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

function Readiness({
  initialView = 'blocks',
  activatesAt = REQUIRED_RELEASE_ACTIVATES_AT,
}: {
  initialView?: ReadinessView;
  activatesAt?: number;
}): JSX.Element {
  const [view, setView] = useState(initialView);
  const [stake, setStake] = useState<StakeCounted>('all');
  return (
    <ReleaseReadiness
      release={release}
      activatesAt={activatesAt}
      view={view}
      stake={stake}
      onChange={(nextView, nextStake) => {
        setView(nextView);
        setStake(nextStake);
      }}
    />
  );
}

/** The bar's key for a state, with its share of all stake; the client rows repeat the label */
const share = (label: string): HTMLElement =>
  screen.getAllByText(label).find(element => element.tagName === 'DT')!.parentElement!;
/** A client that retries at once, so a failure settles within a test */
const impatientClient = (): ReturnType<typeof createQueryClient> => createQueryClient({ retryDelay: 0 });

describe('ReleaseReadiness', () => {
  beforeEach(() => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    server.use(handlers.nodes);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("leaves out what can't be told from every share at once", async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: REQUIRED_RELEASE_ACTIVATES_AT * 1000 });
    server.use(handlers.bounds, handlers.steadyBlocks);
    render(<Readiness activatesAt={REQUIRED_RELEASE_ACTIVATES_AT + 8 * 86400} />, { wrapper });
    fireEvent.click(await screen.findByRole('radio', { name: 'Known' }));
    // 60 of the 171 blocks an hour that can be told, and the projection over the same 57%
    expect(await screen.findByText('of known stake looks updated')).toBeInTheDocument();
    await waitFor(() => expect(share('Updated')).toHaveTextContent('35.1%'));
    expect(share('Not updated')).toHaveTextContent('64.9%');
    expect(screen.queryByText('Other or unknown')).not.toBeInTheDocument();
    expect(screen.getByRole('slider', { name: 'Day' })).toHaveAttribute(
      'aria-valuetext',
      'Jan 9: 68% projected, likely 48% to 88%'
    );
  });

  it('projects the share up to activation, and shows the first projection beside the result after it', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: REQUIRED_RELEASE_ACTIVATES_AT * 1000 });
    server.use(handlers.bounds, handlers.steadyBlocks);
    const { unmount } = render(<Readiness activatesAt={REQUIRED_RELEASE_ACTIVATES_AT + 8 * 86400} />, { wrapper });
    const day = await screen.findByRole('slider', { name: 'Day' });
    // Of the 57% that can be checked: 58.3% by each client's pace, and 9.7% for the date
    expect(day).toHaveAttribute('aria-valuetext', 'Jan 9: 39% projected, likely 27% to 50%');
    fireEvent.keyDown(day, { key: 'ArrowLeft' });
    expect(day).toHaveAttribute('aria-valuetext', expect.stringMatching(/^Jan 8: 3\d% projected/));
    unmount();
    render(<Readiness />, { wrapper });
    expect(await screen.findByText('Dec 30 estimate: 35% (24% to 47%).')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: 'Known' }));
    expect(await screen.findByText('Dec 30 estimate: 62% (42% to 82%).')).toBeInTheDocument();
    expect(screen.getAllByText('Half of known')).toHaveLength(2);
    expect(screen.getByRole('slider', { name: 'Day' })).not.toHaveAttribute(
      'aria-valuetext',
      expect.stringMatching(/projected/)
    );
  });

  it('shows updated, unknown and old stake over the 12 hours to the last whole hour', async () => {
    server.use(handlers.bounds, handlers.blocks);
    render(<Readiness />, { wrapper });
    await screen.findByText('of stake looked updated');
    expect(share('Updated')).toHaveTextContent('20.5%');
    expect(share("Can't tell")).toHaveTextContent('38.6%');
    expect(share('Not updated')).toHaveTextContent('40.8%');
    expect(screen.getByText('Other or unknown').closest('li')).toHaveTextContent('38.6%');
    expect(screen.queryByText('Silver')).not.toBeInTheDocument();
    expect(screen.getByText(/^Silver needs/)).toHaveTextContent('Silver needs v0.1.0-alpha.33');
  });

  it('counts down to activation, with how far the updated share is from half and how it moved', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: REQUIRED_RELEASE_ACTIVATES_AT * 1000 });
    server.use(handlers.bounds, handlers.blocks);
    render(<Readiness activatesAt={REQUIRED_RELEASE_ACTIVATES_AT + 8 * 86400} />, { wrapper });
    await screen.findByText('of stake looks updated');
    expect(screen.getByText('29.5 points to go')).toBeInTheDocument();
    expect(screen.getByText('+20.5 points in a day')).toBeInTheDocument();
  });

  it("claims no shortfall after activation, since stake it can't tell may have updated", async () => {
    server.use(handlers.bounds, handlers.blocks);
    render(<Readiness />, { wrapper });
    await screen.findByText('of stake looked updated');
    expect(screen.queryByText(/points/)).not.toBeInTheDocument();
  });

  it('says when over half has updated', async () => {
    server.use(handlers.bounds, handlers.mostlyUpdated);
    render(<Readiness />, { wrapper });
    expect(await screen.findByText('Over half')).toBeInTheDocument();
    expect(share('Updated')).toHaveTextContent('52.0%');
  });

  it('switches to nodes seen, and names the clients that hide their version', async () => {
    server.use(handlers.bounds, handlers.blocks, handlers.nodes);
    render(<Readiness />, { wrapper });
    fireEvent.click(await screen.findByRole('radio', { name: 'Nodes' }));
    await screen.findByText('Version hidden');
    expect(share('Updated')).toHaveTextContent('14.1%');
    expect(share('Not updated')).toHaveTextContent('79.5%');
    expect(share("Can't tell")).toHaveTextContent('6.4%');
    expect(screen.getByText('Nimbus').closest('li')).toHaveTextContent('Version hidden');
    expect(screen.getByText('Lighthouse').closest('li')).not.toHaveTextContent('Version hidden');
  });

  it('keeps showing blocks when the node counts fail to load', async () => {
    server.use(handlers.bounds, handlers.blocks, handlers.nodesFailure);
    render(<Readiness initialView="nodes" />, { wrapper, client: impatientClient() });
    expect(await screen.findByText("Couldn't load client versions")).toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: 'Blocks' }));
    await screen.findByText('Other or unknown');
    expect(share('Updated')).toHaveTextContent('20.5%');
  });

  it('loads again after a failure when asked', async () => {
    server.use(handlers.bounds, handlers.blocksFailure);
    render(<Readiness />, { wrapper, client: impatientClient() });
    const retry = await screen.findByRole('button', { name: 'Try again' });
    expect(screen.getByRole('link', { name: 'v9.0.0' })).toBeInTheDocument();
    expect(screen.queryByText(/%/)).not.toBeInTheDocument();
    server.use(handlers.blocks);
    fireEvent.click(retry);
    await screen.findByText('Other or unknown');
    expect(share('Updated')).toHaveTextContent('20.5%');
  });

  it('shows no numbers while loading', async () => {
    server.use(handlers.bounds, handlers.blocksPending);
    render(<Readiness />, { wrapper });
    expect(await screen.findByRole('radio', { name: 'Blocks' })).toBeInTheDocument();
    expect(screen.queryByText(/%/)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'v9.0.0' })).toBeInTheDocument();
  });

  it('says when there are no blocks', async () => {
    server.use(handlers.bounds, handlers.noBlocks);
    render(<Readiness />, { wrapper });
    expect(await screen.findByText('No blocks in this window.')).toBeInTheDocument();
  });
});
