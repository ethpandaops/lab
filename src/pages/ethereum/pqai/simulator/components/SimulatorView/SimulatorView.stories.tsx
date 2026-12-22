import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';

import { getDataVizColors } from '@/utils';
import { DEFAULT_SCENARIO, paramsOf, viewOf, type Scenario } from '@/pages/ethereum/pqai/simulator/utils/scenario';
import { simulate, type SimulationInput } from '@/pages/ethereum/pqai/simulator/utils/simulation';

import { SimulatorView } from './SimulatorView';
import type { Answer, TodayCore } from './SimulatorView.types';

const DAY = '2026-12-21';
const holders = Array.from({ length: 24 }, (_, i) => ({ id: `Holder ${i + 1}`, eth: Math.round(4_000_000 / (i + 2)) }));
const largest = holders.slice(0, 20).map(({ id }) => ({ id, name: id }));
const [first, second, third] = holders;

/** Holders with small validators, the largest three with some at 2,048 ETH */
const input: SimulationInput = {
  groups: holders.map(({ id, eth }, i) => ({
    seed: i + 1,
    organisation: id,
    operatorOrganisation: id,
    operator: id,
    oneAddress: true,
    smallCount: eth / 32,
    smallEth: eth,
    largeEth: i < 3 ? Array.from({ length: 1000 }, () => 2048) : [],
    arrivingEth: 0,
  })),
  paces: [],
  depositedPerDay: 0,
  exitedPerDay: 0,
};
const answer = (scenario: Scenario): Answer => ({
  scenario,
  result: simulate(input, paramsOf(scenario, DAY), viewOf(scenario)),
});
const today: TodayCore = {
  day: DAY,
  epoch: 497_556,
  coreEth: 6_270_000,
  networkEth: 40_000_000,
  minEth: 32,
  validators: 700_000,
  needed: [2, 2, 3],
  entities: [first, second, third].flatMap(h =>
    h ? [{ entity: h.id, seats: 1000, coreEth: 2_090_000, total: null }] : []
  ),
};
const { CHART_CATEGORICAL_COLORS, DATA_COLORS } = getDataVizColors();
const charted = holders.slice(0, 10).map(h => h.id);
const everyone: Scenario = { ...DEFAULT_SCENARIO, top: 20, rest: 100 };

const meta: Meta<typeof SimulatorView> = {
  title: 'Pages/Ethereum/PQAI/Simulator/SimulatorView',
  component: SimulatorView,
  parameters: {
    layout: 'fullscreen',
    // Links in text stand out by colour alone, whose contrast comes from the theme tokens, as in .storybook/preview.tsx
    a11y: { config: { rules: ['color-contrast', 'link-in-text-block'].map(id => ({ id, enabled: false })) } },
  },
  args: {
    scenario: DEFAULT_SCENARIO,
    onScenario: fn(),
    shown: answer(DEFAULT_SCENARIO),
    running: false,
    failed: false,
    onRetry: fn(),
    pinned: null,
    onPin: fn(),
    onUnpin: fn(),
    link: () => 'https://lab.ethpandaops.io/ethereum/pqai/simulator',
    day: DAY,
    today,
    largest,
    charted,
    colors: charted.map((_, i) => CHART_CATEGORICAL_COLORS[i % CHART_CATEGORICAL_COLORS.length] ?? ''),
    restColor: DATA_COLORS.slate,
    names: { name: id => id, organisation: id => id, page: () => null },
    withQueues: true,
  },
  decorators: [
    Story => (
      <div className="min-w-150 bg-background">
        <Story />
      </div>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof SimulatorView>;

export const Default: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.click(await canvas.findByRole('button', { name: 'Nobody merges' }));
    await expect(args.onScenario).toHaveBeenLastCalledWith({ top: 0, rest: 0, who: null, stake: 100 });

    await userEvent.click(canvas.getByRole('button', { name: 'Choose who' }));
    await expect(args.onScenario).toHaveBeenLastCalledWith({ who: largest.slice(0, 10).map(h => h.id) });

    canvas.getByRole('slider', { name: 'Runs of the simulation' }).focus();
    await userEvent.keyboard('{ArrowDown}{ArrowDown}');
    await expect(canvas.getByText('Run 2')).toBeVisible();
    await userEvent.keyboard('{Escape}');
    await expect(canvas.getByText('Middle value')).toBeVisible();

    const [pile] = canvas.getAllByRole('button', { name: /^Stop finality: \d+ in [1-9]\d* of 200 runs$/ });
    if (!pile) throw new Error('No runs to pick');
    await userEvent.click(pile);
    await expect(pile).toHaveAttribute('aria-pressed', 'true');
    await expect(canvas.getByText(/picked out/)).toBeVisible();
  },
};

/** Two scenarios side by side, the current one with nothing left to chance */
export const Pinned: Story = {
  args: { scenario: everyone, shown: answer(everyone), pinned: answer(DEFAULT_SCENARIO) },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByText('Pinned: Half merge')).toBeVisible();
    await expect(canvas.getByText('Nothing is left to chance here, so all 200 runs are the same')).toBeVisible();
    await userEvent.click(canvas.getByRole('button', { name: 'Unpin' }));
    await expect(args.onUnpin).toHaveBeenCalled();
  },
};

/** The largest organisations picked by name, with the other assumptions open */
export const ChosenStakers: Story = {
  args: { scenario: { ...DEFAULT_SCENARIO, who: [first?.id ?? ''], core: 6144 } },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.click(await canvas.findByText('Holder 2', { selector: 'label' }));
    await expect(args.onScenario).toHaveBeenLastCalledWith({ who: ['Holder 1', 'Holder 2'] });
    await userEvent.click(canvas.getByRole('button', { name: /More assumptions/ }));
    await expect(await canvas.findByRole('slider', { name: 'Exits' })).toBeVisible();
  },
};

/** The first validators are still loading, so there is nothing to change yet */
export const Loading: Story = {
  args: { shown: null, today: null, day: null, largest: [], charted: [], colors: [], running: false },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByRole('button', { name: 'Half merge' })).toBeDisabled();
    await expect(canvas.getByRole('button', { name: 'Copy link' })).toBeDisabled();
  },
};

/** The queue tables can't be read, and the simulation stopped */
export const Unavailable: Story = {
  args: { shown: null, withQueues: false, failed: true },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByText("Validator queues aren't available")).toBeVisible();
    await userEvent.click(canvas.getByRole('button', { name: 'Try again' }));
    await expect(args.onRetry).toHaveBeenCalled();
  },
};
