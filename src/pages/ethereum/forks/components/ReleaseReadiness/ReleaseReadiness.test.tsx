import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useState, type JSX, type ReactNode } from 'react';
import { NetworkContext } from '@/contexts/NetworkContext';
import { fireEvent, render, screen, server, waitFor } from '@/test-utils';
import {
  REQUIRED_RELEASE_ACTIVATES_AT,
  REQUIRED_RELEASE_SINCE,
  requiredReleasesHandlers as handlers,
  requiredReleasesNetwork,
  requiredReleasesTestnet,
} from '@/test-utils/handlers';
import { getRequiredReleases, type StakeCounted } from '@/pages/ethereum/forks/utils/required-releases';
import type { GroupedBy } from '@/pages/ethereum/forks/utils/stake-groups';
import { createQueryClient } from '@/utils/query-client';
import { ReleaseReadiness } from './ReleaseReadiness';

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

function Readiness({ activatesAt = REQUIRED_RELEASE_ACTIVATES_AT }: { activatesAt?: number }): JSX.Element {
  const [stake, setStake] = useState<StakeCounted>('all');
  const [by, setBy] = useState<GroupedBy>();
  return (
    <ReleaseReadiness
      release={release}
      activatesAt={activatesAt}
      stake={stake}
      onStakeChange={setStake}
      by={by}
      onByChange={setBy}
    />
  );
}

/** The bar's key for a state, with its share of all stake */
const share = (label: string): HTMLElement =>
  screen.getAllByText(label).find(element => element.tagName === 'DT')!.parentElement!;
/** A client that retries at once, so a failure settles within a test */
const impatientClient = (): ReturnType<typeof createQueryClient> => createQueryClient({ retryDelay: 0 });

describe('ReleaseReadiness', () => {
  beforeEach(() => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    server.use(handlers.operators, handlers.operatorStakeDay, handlers.operatorStake, handlers.operatorNames);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("leaves out what can't be told from every share at once", async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: REQUIRED_RELEASE_ACTIVATES_AT * 1000 });
    server.use(handlers.bounds, handlers.steadyBlocks);
    render(<Readiness activatesAt={REQUIRED_RELEASE_ACTIVATES_AT + 8 * 86400} />, { wrapper });
    fireEvent.click(await screen.findByRole('radio', { name: 'Known stake' }));
    // 60 of the 171 blocks an hour that can be told, and the projection over the same 57%
    expect(await screen.findByText('of known stake looks updated')).toBeInTheDocument();
    await waitFor(() => expect(share('Updated')).toHaveTextContent('35.1%'));
    expect(share('Not updated')).toHaveTextContent('64.9%');
    expect(screen.queryByText('Other or unknown')).not.toBeInTheDocument();
    expect(screen.getByRole('slider', { name: 'Updated share by day' })).toHaveAttribute(
      'aria-valuetext',
      'Jan 9: 68% projected, likely 48% to 88%'
    );
  });

  it('projects the share up to activation, and shows the first projection beside the result after it', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: REQUIRED_RELEASE_ACTIVATES_AT * 1000 });
    server.use(handlers.bounds, handlers.steadyBlocks);
    const { unmount } = render(<Readiness activatesAt={REQUIRED_RELEASE_ACTIVATES_AT + 8 * 86400} />, { wrapper });
    const day = await screen.findByRole('slider', { name: 'Updated share by day' });
    // Of the 57% that can be checked: 58.3% by each client's pace, and 9.7% for the date
    expect(day).toHaveAttribute('aria-valuetext', 'Jan 9: 39% projected, likely 27% to 50%');
    fireEvent.keyDown(day, { key: 'ArrowLeft' });
    expect(day).toHaveAttribute('aria-valuetext', expect.stringMatching(/^Jan 8: 3\d% projected/));
    unmount();
    render(<Readiness />, { wrapper });
    expect(await screen.findByText('Dec 30 estimate: 35% (24% to 47%).')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: 'Known stake' }));
    expect(await screen.findByText('Dec 30 estimate: 62% (42% to 82%).')).toBeInTheDocument();
    expect(screen.getAllByText('Half of known')).toHaveLength(2);
    expect(screen.getByRole('slider', { name: 'Updated share by day' })).not.toHaveAttribute(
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
    fireEvent.click(screen.getByRole('radio', { name: 'By client' }));
    expect(
      screen.getByRole('button', { name: "Other or unknown: 0% updated, 0% not updated, 100% can't tell" })
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Silver: / })).not.toBeInTheDocument();
  });

  it('gathers the blocks by operator until the reader chooses, with the shares of each on demand', async () => {
    server.use(handlers.bounds, handlers.blocks);
    render(<Readiness />, { wrapper });
    const coinbase = await screen.findByRole('button', {
      name: "Coinbase: 0% updated, 20% not updated, 80% can't tell",
    });
    expect(
      screen.getAllByRole('button', { name: /% updated/ }).map(button => button.getAttribute('aria-label'))
    ).toEqual([
      "Binance: 100% updated, 0% not updated, 0% can't tell",
      "Coinbase: 0% updated, 20% not updated, 80% can't tell",
      "Figment: 0% updated, 2% not updated, 98% can't tell",
      "Everyone else: 0% updated, 71% not updated, 29% can't tell",
    ]);
    expect(screen.queryByText(/^By the client version/)).not.toBeInTheDocument();
    fireEvent.click(coinbase);
    // Its share is of validators, not of the blocks it happened to make
    expect(screen.getAllByText('33.0% of stake')).toHaveLength(2);
    expect(screen.getByText('By the client version in 200 blocks over 12 hours.')).toBeInTheDocument();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByText(/^By the client version/)).not.toBeInTheDocument();
  });

  it("says it can't tell for an operator that hides nearly every version, rather than not updated", async () => {
    server.use(handlers.bounds, handlers.blocks);
    render(<Readiness />, { wrapper });
    fireEvent.click(await screen.findByRole('radio', { name: 'Known stake' }));
    fireEvent.click(await screen.findByRole('button', { name: "Figment: can't tell" }));
    expect(screen.getByText("Can't tell for 98% of its blocks.")).toBeInTheDocument();
    // 40 of 200 say too little about the rest
    expect(screen.getByRole('button', { name: "Coinbase: can't tell" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Everyone else: 0% updated, 100% not updated' }));
    expect(screen.getByText(/^Leaves out 29% we can't tell/)).toBeInTheDocument();
  });

  it.each([
    ['operators fail', handlers.operatorsFailure],
    ['the stake of operators fails', handlers.operatorStakeFailure],
  ])('shows clients when %s to load, and says so to a reader who asks for operators', async (_, failure) => {
    server.use(handlers.bounds, handlers.blocks, failure);
    render(<Readiness />, { wrapper, client: impatientClient() });
    expect(await screen.findByRole('button', { name: /^Prysm: / })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: 'By operator' }));
    expect(await screen.findByText("Couldn't load operators")).toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: 'By client' }));
    expect(screen.getByRole('button', { name: /^Prysm: / })).toBeInTheDocument();
  });

  it("goes by the day before's stake while the newest day has none", async () => {
    server.use(handlers.bounds, handlers.blocks, handlers.operatorStakeLate);
    render(<Readiness />, { wrapper });
    fireEvent.click(await screen.findByRole('button', { name: /^Coinbase: / }));
    expect(screen.getAllByText('33.0% of stake')).toHaveLength(2);
  });

  it("works through each panel's method with its own numbers, on demand", async () => {
    server.use(handlers.bounds, handlers.blocks);
    render(<Readiness />, { wrapper });
    fireEvent.click(await screen.findByRole('button', { name: 'How updated stake is worked out' }));
    expect(screen.getByText('Divide: 226 of 1,100 is 20.5%.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: 'Known stake' }));
    expect(screen.getByText("Leave out can't tell, then divide: 226 of 675 is 33.5%.")).toBeInTheDocument();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByText("How it's worked out")).not.toBeInTheDocument();
    fireEvent.click(await screen.findByRole('button', { name: 'How each group is worked out' }));
    expect(screen.getByText(/for one group here, 226 of 226 is 100%\.$/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: 'By client' }));
    expect(screen.getByText(/for one client here, 0 of 409 is 0%\.$/)).toBeInTheDocument();
  });

  it("names a testnet's operators as Dora does, with those whose validators made no block", async () => {
    server.use(handlers.bounds, handlers.blocks, handlers.operatorStakeOffline, handlers.operatorNamesFromDora);
    render(
      <NetworkContext
        value={{
          currentNetwork: requiredReleasesTestnet,
          networks: [requiredReleasesTestnet],
          isLoading: false,
          setCurrentNetwork: vi.fn(),
        }}
      >
        <Readiness />
      </NetworkContext>
    );
    fireEvent.click(await screen.findByRole('button', { name: 'offline: no blocks' }));
    expect(screen.getByText('No blocks in 12 hours.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Dora' })).toHaveAttribute('href', 'https://dora.example');
    expect(screen.queryByText(/Stakalytics/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'How each group is worked out' }));
    expect(screen.getByText(/^Take the same 12 hours of Hoodi blocks/)).toBeInTheDocument();
    expect(screen.queryByText(/Lido/)).not.toBeInTheDocument();
  });

  it('works through blocks that all hide their version', async () => {
    server.use(handlers.bounds, handlers.unknownBlocks);
    render(<Readiness />, { wrapper });
    fireEvent.click(await screen.findByRole('button', { name: 'How updated stake is worked out' }));
    expect(screen.getByText('Divide: 0 of 1,000 is 0.0%.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: 'Known stake' }));
    expect(await screen.findByText('No blocks in this window.')).toBeInTheDocument();
  });

  it('shows how the updated share built up by day, by operator or client, ending at the total', async () => {
    server.use(handlers.bounds, handlers.blocks);
    render(<Readiness />, { wrapper });
    const chart = await screen.findByRole('slider', { name: 'Who updated, by day' });
    expect(screen.getByText('How the 20.5% built up')).toBeInTheDocument();
    expect(chart).toHaveAttribute('aria-valuetext', 'Jan 1: Binance 20.5%');
    fireEvent.keyDown(chart, { key: 'ArrowLeft' });
    expect(chart).toHaveAttribute('aria-valuetext', 'Dec 31: Binance 11.0%');
    fireEvent.click(screen.getByRole('radio', { name: 'By client' }));
    expect(screen.getByRole('slider', { name: 'Who updated, by day' })).toHaveAttribute(
      'aria-valuetext',
      expect.stringMatching(/Lighthouse/)
    );
  });

  it('names the operator of updated custom builds, which match no release', async () => {
    server.use(handlers.bounds, handlers.customBuilds, handlers.operatorsCustomBuilds);
    render(<Readiness />, { wrapper });
    expect(await screen.findByRole('slider', { name: 'Who updated, by day' })).toHaveAttribute(
      'aria-valuetext',
      'Jan 1: Binance 20.0%'
    );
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

  it('loads again after a failure when asked', async () => {
    server.use(handlers.bounds, handlers.blocksFailure);
    render(<Readiness />, { wrapper, client: impatientClient() });
    const retry = await screen.findByRole('button', { name: 'Try again' });
    expect(screen.getByRole('link', { name: 'v9.0.0' })).toBeInTheDocument();
    expect(screen.queryByText(/%/)).not.toBeInTheDocument();
    server.use(handlers.blocks);
    fireEvent.click(retry);
    await screen.findByText('Everyone else');
    expect(share('Updated')).toHaveTextContent('20.5%');
  });

  it('says when there are no blocks', async () => {
    server.use(handlers.bounds, handlers.noBlocks);
    render(<Readiness />, { wrapper });
    expect(await screen.findByText('No blocks in this window.')).toBeInTheDocument();
  });

  it('shows no numbers while loading', async () => {
    server.use(handlers.bounds, handlers.blocksPending);
    render(<Readiness />, { wrapper });
    expect(await screen.findByRole('radio', { name: 'All stake' })).toBeInTheDocument();
    expect(screen.queryByText(/\d%/)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'v9.0.0' })).toBeInTheDocument();
  });
});
