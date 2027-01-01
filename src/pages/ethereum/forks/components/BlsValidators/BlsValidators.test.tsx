import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { JSX, ReactNode } from 'react';
import { NetworkContext } from '@/contexts/NetworkContext';
import type { Network } from '@/hooks/useConfig';
import { fireEvent, render, screen, server } from '@/test-utils';
import { blsValidatorsHandlers as handlers, blsValidatorsNetwork as network } from '@/test-utils/handlers';
import { NOW_MS } from '@/test-utils/time';
import { createQueryClient } from '@/utils/query-client';
import { BlsValidators } from './BlsValidators';

const DAY_MS = 86_400_000;

const show = (on: Network = network, client = createQueryClient({ retry: false })): void => {
  const wrapper = ({ children }: { children: ReactNode }): JSX.Element => (
    <NetworkContext value={{ currentNetwork: on, networks: [on], isLoading: false, setCurrentNetwork: vi.fn() }}>
      {children}
    </NetworkContext>
  );
  render(<BlsValidators network={on} />, { wrapper, client });
};

describe('BlsValidators', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: NOW_MS });
    server.use(...handlers.success);
  });
  afterEach(() => vi.useRealTimers());

  it("projects what is left at each target at the last 30 days' pace, and says they aren't confirmed", async () => {
    show();
    // 1,000 less 10 a day for 20 days, and 50 a day for none
    expect(await screen.findByText('left on 0x00 at Izar')).toBeInTheDocument();
    expect(await screen.findByText("At today's pace: ~32k ETH, 80% of today's")).toBeInTheDocument();
    expect(screen.getByText('~900')).toBeInTheDocument();
    expect(screen.getByText('to clear it')).toHaveTextContent('50 a day to clear it');
    expect(screen.getByText('20 to Izar. Targets, not confirmed.')).toBeInTheDocument();
    expect(screen.getAllByText('Target')).toHaveLength(2);
    fireEvent.click(screen.getByRole('radio', { name: 'Nov 15' }));
    expect(screen.getByText("At today's pace: ~20k ETH, 50% of today's")).toBeInTheDocument();
    expect(screen.getByText('40 days to Heze')).toBeInTheDocument();
  });

  it('counts deposits at risk and the new validators of the last 12 months', async () => {
    show();
    expect(await screen.findByText('1 of 14 deposits in the queue')).toBeInTheDocument();
    expect(screen.getByText(/in 12 months, 1 since converted/)).toHaveTextContent('2 in 12 months');
  });

  it('adds up the conversions of the range shown', async () => {
    show();
    expect(await screen.findByText('in the last 90 days', { exact: false })).toHaveTextContent(
      '900 in the last 90 days'
    );
    fireEvent.click(screen.getByRole('radio', { name: '2 years' }));
    // 399 whole days of 10, 30 more on one of them, and 1 so far today
    expect(screen.getByText(/since Oct 2024/)).toHaveTextContent('4,021 since Oct 2024');
  });

  it('tells more about a holder on request', async () => {
    show();
    fireEvent.click(await screen.findByRole('button', { name: /^Kiln/ }));
    expect(screen.getByText('Kiln: 12k ETH. None gone in 30 days.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Not matched/ }));
    expect(
      screen.getByText('Not matched: 24k ETH. 60 silent. 40 exited and stuck. 240 fewer active than 30 days ago.')
    ).toBeInTheDocument();
  });

  it('projects nothing once a target passed without the fork', async () => {
    vi.setSystemTime(NOW_MS + 21 * DAY_MS);
    show();
    expect(await screen.findByText('on 0x00 today')).toBeInTheDocument();
    expect(screen.getByText('Heze has no date')).toBeInTheDocument();
    expect(screen.queryByText('At Izar')).not.toBeInTheDocument();
    expect(screen.queryByText(/a day$/)).not.toBeInTheDocument();
  });

  it('reports the deposits lost once Heze is live, and holds the count once Izar is', async () => {
    const live: Network = {
      ...network,
      planned_forks: network.planned_forks!.map(fork => ({ ...fork, confirmed: true })),
    };
    vi.setSystemTime(NOW_MS + 12 * DAY_MS);
    show(live);
    expect(await screen.findByText(/made since Heze/)).toHaveTextContent(
      '1 deposit made since Heze was lost, with 32 ETH.'
    );
    vi.setSystemTime(NOW_MS + 30 * DAY_MS);
    show(live);
    expect(await screen.findByText('still on 0x00 at Izar')).toBeInTheDocument();
    expect(screen.getByText('Izar is live')).toBeInTheDocument();
  });

  it('keeps the rest of the page when a table is missing', async () => {
    server.use(handlers.holdersFailure);
    show();
    expect(await screen.findByText("Couldn't load who holds them")).toBeInTheDocument();
    expect(await screen.findByText("At today's pace: 80% of today's")).toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: 'ETH' })).not.toBeInTheDocument();
  });

  it("doesn't guess who converts when it can't tell who left lately", async () => {
    server.use(handlers.stakeFailure);
    show();
    fireEvent.click(await screen.findByRole('button', { name: /^Kiln/ }));
    expect(screen.getByText('Kiln: 12k ETH.')).toBeInTheDocument();
    expect(screen.getByText("Couldn't refresh who holds them")).toBeInTheDocument();
    expect(await screen.findByText('left on 0x00 at Izar')).toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: 'At Izar' })).not.toBeInTheDocument();
  });

  it('names the day of a count that is late', async () => {
    server.use(handlers.lateCount);
    show();
    expect(await screen.findByText(/of Sep 24's count$/)).toBeInTheDocument();
    expect(screen.getAllByText('Sep 24')).toHaveLength(2);
    expect(screen.getAllByText('Today')).toHaveLength(1);
    // 1,020 less 10 a day for a day and a half, over the 20 days from now and not from the count
    expect(screen.getByText('to clear it')).toHaveTextContent('51 a day to clear it');
  });
});
