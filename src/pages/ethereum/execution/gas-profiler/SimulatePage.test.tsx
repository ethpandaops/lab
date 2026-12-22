import type { JSX, ReactNode } from 'react';
import { delay, http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NetworkContext } from '@/contexts/NetworkContext';
import type { BlockSimulation } from '@/lab-api';
import { fireEvent, render, screen, server, waitFor } from '@/test-utils';
import { gloasNetwork } from '@/test-utils/handlers';
import { SimulatePage } from './SimulatePage';

const BEFORE = 4_200_000;
const AFTER = 4_219_717;

// jsdom has no canvas for the charts to draw on
vi.mock('echarts-for-react/lib/core', () => ({ default: () => null }));

let block = BEFORE;
vi.mock('@tanstack/react-router', async importOriginal => ({
  ...(await importOriginal<typeof import('@tanstack/react-router')>()),
  useSearch: () => ({ block }),
}));

const parameter = (value: number): { value: number; description: string } => ({ value, description: '' });

const simulated: unknown[] = [];
const simulation = (blockNumber: number): BlockSimulation => {
  const gas =
    blockNumber >= AFTER
      ? { gasUsed: 9_000_000, executionGasUsed: 4_000_000, stateGasUsed: 9_000_000 }
      : { gasUsed: 5_000_000 };
  const summary = { ...gas, gasLimit: 60_000_000, wouldExceedLimit: false };
  return { blockNumber, original: summary, simulated: summary, transactions: [], opcodeBreakdown: {} };
};

function Wrapper({ children }: { children: ReactNode }): JSX.Element {
  return (
    <NetworkContext
      value={{ currentNetwork: gloasNetwork, setCurrentNetwork: vi.fn(), networks: [gloasNetwork], isLoading: false }}
    >
      {children}
    </NetworkContext>
  );
}

beforeEach(() => {
  simulated.length = 0;
  Element.prototype.scrollIntoView = vi.fn(); // jsdom has none
  server.use(
    http.get('*/api/v1/gas-profiler/hoodi/gas-schedule', ({ request }) => {
      const after = Number(new URL(request.url).searchParams.get('block')) >= AFTER;
      const parameters = after
        ? {
            TX_BASE: parameter(12_000),
            TX_CREATE_BASE: parameter(24_000),
            TX_CALL: parameter(3_000),
            STATE_BYTE: parameter(1_530),
          }
        : {
            TX_BASE: parameter(21_000),
            TX_CREATE_BASE: parameter(53_000),
            TX_CALL: parameter(0),
            SSTORE_SET: parameter(20_000),
          };
      return HttpResponse.json({ parameters });
    }),
    http.post('*/api/v1/gas-profiler/hoodi/simulate-block', async ({ request }) => {
      const body = (await request.json()) as { blockNumber: number };
      simulated.push(body);
      return HttpResponse.json(simulation(body.blockNumber));
    })
  );
});

const allBlocksSimulated = (): Promise<HTMLElement> =>
  screen.findByText('New', { selector: 'button' }, { timeout: 4_000 });
const preset = (): HTMLElement => screen.getByRole('button', { name: 'Glamsterdam' });

describe('SimulatePage', () => {
  it('simulates a block from before the fork at Glamsterdam’s prices', async () => {
    block = BEFORE;
    render(<SimulatePage />, { wrapper: Wrapper });
    await waitFor(() => expect(preset()).toBeEnabled());

    fireEvent.click(preset());
    fireEvent.click(await screen.findByRole('button', { name: 'Apply & Simulate' }));

    await allBlocksSimulated();
    // A plain transfer still costs 21,000, now as base + call + value
    expect(simulated[0]).toMatchObject({
      blockNumber: BEFORE,
      gasSchedule: { overrides: { TX_BASE: 12_000, TX_CALL: 3_000, TX_VALUE: 6_000, SSTORE_SET: 108_020 } },
    });
  });

  it('drops the prices chosen for one side of the fork on the other', async () => {
    block = BEFORE;
    render(<SimulatePage />, { wrapper: Wrapper });
    await waitFor(() => expect(preset()).toBeEnabled());
    fireEvent.click(preset());
    fireEvent.click(await screen.findByRole('button', { name: 'Apply & Simulate' }));
    await allBlocksSimulated();
    expect(screen.getByText('TX_CREATE_BASE')).toBeInTheDocument();

    fireEvent.change(screen.getByDisplayValue(String(BEFORE)), { target: { value: String(AFTER) } });
    await waitFor(() => expect(preset()).toHaveAttribute('title', expect.stringContaining('already')));
    expect(screen.queryByText('TX_CREATE_BASE')).not.toBeInTheDocument();
  });

  it('refuses blocks on both sides of the fork, whose prices differ', async () => {
    block = AFTER - 1;
    render(<SimulatePage />, { wrapper: Wrapper });
    await waitFor(() => expect(preset()).toBeEnabled());
    fireEvent.click(preset());
    fireEvent.click(await screen.findByRole('button', { name: 'Apply & Simulate' }));

    expect(await screen.findByText(/cross the Glamsterdam fork/)).toBeInTheDocument();
    expect(simulated).toHaveLength(0);
  });

  it('simulates blocks that end right before the fork', async () => {
    block = AFTER - 10;
    render(<SimulatePage />, { wrapper: Wrapper });
    await waitFor(() => expect(preset()).toBeEnabled());
    fireEvent.click(preset());
    fireEvent.click(await screen.findByRole('button', { name: 'Apply & Simulate' }));

    await allBlocksSimulated();
    expect(simulated).toHaveLength(10);
    expect(simulated.at(-1)).toMatchObject({ blockNumber: AFTER - 1 });
  });

  it('stops simulating once the page is left', async () => {
    block = BEFORE;
    let release = (): void => undefined;
    const released = new Promise<void>(resolve => (release = resolve));
    server.use(
      http.post('*/api/v1/gas-profiler/hoodi/simulate-block', async ({ request }) => {
        const body = (await request.json()) as { blockNumber: number };
        simulated.push(body);
        await released;
        return HttpResponse.json(simulation(body.blockNumber));
      })
    );
    const { unmount } = render(<SimulatePage />, { wrapper: Wrapper });
    await waitFor(() => expect(preset()).toBeEnabled());
    fireEvent.click(preset());
    fireEvent.click(await screen.findByRole('button', { name: 'Apply & Simulate' }));
    await waitFor(() => expect(simulated).toHaveLength(1));

    unmount();
    release();
    await delay(100);
    expect(simulated).toHaveLength(1);
  });

  it('waits for the prices of the last block', async () => {
    block = BEFORE;
    server.use(
      http.get('*/api/v1/gas-profiler/hoodi/gas-schedule', async ({ request }) => {
        if (new URL(request.url).searchParams.get('block') !== String(BEFORE)) await delay('infinite');
        return HttpResponse.json({ parameters: { TX_BASE: parameter(21_000) } });
      })
    );
    render(<SimulatePage />, { wrapper: Wrapper });

    await waitFor(() => expect(screen.getByRole('button', { name: 'Configure' })).toBeEnabled());
    expect(preset()).toBeDisabled();
    expect(screen.getByText('Simulate', { selector: 'button' })).toBeDisabled();
  });

  it('refuses to simulate when the prices of the last block fail to load', async () => {
    block = BEFORE;
    server.use(
      http.get('*/api/v1/gas-profiler/hoodi/gas-schedule', ({ request }) =>
        new URL(request.url).searchParams.get('block') === String(BEFORE)
          ? HttpResponse.json({ parameters: { TX_BASE: parameter(21_000) } })
          : HttpResponse.json({ code: 503, message: 'unavailable' }, { status: 503 })
      )
    );
    render(<SimulatePage />, { wrapper: Wrapper });
    await waitFor(() => expect(preset()).toBeEnabled());
    fireEvent.click(preset());
    fireEvent.click(await screen.findByRole('button', { name: 'Apply & Simulate' }));

    expect(await screen.findByText(/Couldn’t load the gas prices/)).toBeInTheDocument();
    expect(simulated).toHaveLength(0);
  });

  it('says Simulate is unavailable while its calls are blocked, and recovers by itself', async () => {
    block = BEFORE;
    let blocked = true;
    server.use(
      http.get('*/api/v1/gas-profiler/hoodi/gas-schedule', () =>
        blocked
          ? HttpResponse.json({ error: 'method not supported: xatu_getGasSchedule' }, { status: 400 })
          : HttpResponse.json({ parameters: { TX_BASE: parameter(21_000) } })
      )
    );
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(<SimulatePage />, { wrapper: Wrapper });

    expect(await screen.findByText(/Simulate is unavailable right now/)).toBeInTheDocument();
    expect(screen.queryByText(/method not supported|retry|Ready to Simulate/)).not.toBeInTheDocument();
    expect(screen.getByText('Simulate', { selector: 'button' })).toBeDisabled();

    blocked = false;
    await vi.advanceTimersByTimeAsync(5 * 60 * 1000);
    await waitFor(() => expect(preset()).toBeEnabled());
    expect(screen.queryByText(/Simulate is unavailable/)).not.toBeInTheDocument();
    vi.useRealTimers();
  });

  it('offers no preset for a block that already has Glamsterdam’s prices, and shows its state gas', async () => {
    block = AFTER;
    render(<SimulatePage />, { wrapper: Wrapper });
    await waitFor(() => expect(preset()).toHaveAttribute('title', expect.stringContaining('already')));
    expect(preset()).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Configure' }));
    const [firstPrice] = await screen.findAllByRole('spinbutton');
    fireEvent.change(firstPrice!, { target: { value: '1000' } });
    fireEvent.click(screen.getByText('Simulate', { selector: 'button' }));

    await allBlocksSimulated();
    expect(screen.getByRole('row', { name: 'State 9,000,000 9,000,000', hidden: true })).toBeInTheDocument();
    expect(screen.getByRole('row', { name: 'Execution 4,000,000 4,000,000', hidden: true })).toBeInTheDocument();
  });
});
