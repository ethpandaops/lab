import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fireEvent, fn, screen, userEvent, within } from 'storybook/test';

import { getDataVizColors } from '@/utils';
import { DEFAULT_SCENARIO, paramsOf, withView, type Scenario } from '@/pages/ethereum/pqai/simulator/utils/scenario';
import { simulate, type SimulationInput } from '@/pages/ethereum/pqai/simulator/utils/simulation';
import type { TodayCore } from '@/pages/ethereum/pqai/simulator/utils/today';

import { SimulatorView } from './SimulatorView';
import type { Answer } from './SimulatorView.types';

const DAY = '2026-12-21';
const holders = Array.from({ length: 24 }, (_, i) => ({ id: `Holder ${i + 1}`, eth: Math.round(4_000_000 / (i + 2)) }));
const largest = holders.slice(0, 20).map(({ id }) => ({ id, name: id }));
const [first, second, third] = holders;

/** Holders with small validators, the largest three with some at 2,048 ETH */
const input: SimulationInput = {
  groups: holders.map(({ id, eth }, i) => ({
    seed: i + 1,
    owner: id,
    organisation: id,
    operatorOrganisation: id,
    operator: id,
    forClients: false,
    oneAddress: true,
    smallCount: eth / 32,
    smallEth: eth,
    largeEth: i < 3 ? Array.from({ length: 1000 }, () => 2048) : [],
    arrivingEth: 0,
    deposits: { starting: [], eth: 0 },
  })),
  stakers: holders.map(({ id, eth }) => ({
    organisation: id,
    operatorOrganisation: id,
    smallEth: eth,
    recentEth: 0,
    mergedEth: 0,
  })),
  mergeHistory: [
    { merging: [0], paused: [0], near: [0], untouched: [1] },
    { merging: [0], paused: [0], near: [0], untouched: [2, 0.4, 0.9] },
  ],
  fullness: { average: 1, own: {} },
  deposited: { expected: 0, lastMonth: 0 },
  exited: { expected: 0, lastMonth: 0 },
  largeDeposits: 0,
  strays: { deposits: 0, exits: 0, merging: 1 },
  active: {
    validators: 700_000,
    eth: 40_000_000,
    legacy: 8000,
    exiting: { validators: 30_000, eth: 960_000 },
    consolidating: { validators: 40_000, eth: 1_280_000 },
  },
};
const answer = (scenario: Scenario): Answer => ({
  scenario,
  result: simulate(input, paramsOf(scenario, DAY, '2027-01-26'), scenario.by, scenario.runs),
});
const today: TodayCore = {
  day: DAY,
  epoch: 497_556,
  coreEth: 6_270_000,
  networkEth: 40_000_000,
  minEth: 32,
  validators: 700_000,
  needed: [2, 2, 3],
  neededOfAll: [3, 6, 11],
  entities: [first, second, third].flatMap(h =>
    h ? [{ entity: h.id, seats: 1000, coreEth: 2_090_000, total: null }] : []
  ),
};
const { CHART_CATEGORICAL_COLORS, DATA_COLORS } = getDataVizColors();
const charted = holders.slice(0, 10).map(h => h.id);
/** Everyone merging and registering on the day of the snapshot, so nothing is left to chance */
const certain: Scenario = { ...DEFAULT_SCENARIO, top: 20, rest: 100, fork: DAY, register: 'all' };

const tooEarly: Scenario = { ...DEFAULT_SCENARIO, fork: '2026-12-31' };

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
    holders: new Map(holders.map(h => [h.id, { validators: h.eth / 32, eth: h.eth }])),
    forks: [
      { day: '2027-01-26', name: 'Glamsterdam', expected: true },
      { day: DEFAULT_SCENARIO.fork, name: 'Izar', expected: false },
    ],
    largest,
    charted,
    colors: charted.map((_, i) => CHART_CATEGORICAL_COLORS[i % CHART_CATEGORICAL_COLORS.length] ?? ''),
    restColor: DATA_COLORS.slate,
    names: { name: id => id, organisation: id => id, page: () => null },
    withQueues: true,
    through: DAY,
    span: { nobody: 14_400_000, everyone: 36_900_000 },
    older: false,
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
    await userEvent.click(await canvas.findByRole('button', { name: 'Operator' }));
    await expect(args.onScenario).toHaveBeenLastCalledWith(withView(DEFAULT_SCENARIO, 'operator_organisation'));
    await userEvent.click(canvas.getByRole('button', { name: 'Preset: Half merge' }));
    await userEvent.click(await screen.findByRole('option', { name: /^Nobody merges/ }));
    await expect(args.onScenario).toHaveBeenLastCalledWith(expect.objectContaining({ top: 0, rest: 0, who: null }));

    const half = canvas.getByRole('button', { name: /^Over ½ of the core/ });
    await userEvent.click(half);
    await expect(half).toHaveAttribute('aria-pressed', 'true');
    await expect(
      canvas.getByRole('img', { name: /owners hold over half of the core, in .* of 1,000 runs$/ })
    ).toBeVisible();
  },
};

/** Two scenarios together, the current one with nothing left to chance */
export const Pinned: Story = {
  args: { scenario: certain, shown: answer(certain), pinned: answer(DEFAULT_SCENARIO) },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByText(/^Pinned: Half merge/)).toBeVisible();
    await expect(canvas.getAllByText('in every run')).toHaveLength(3);
  },
};

/** Stakers picked by name, one of them merging less, with the advanced settings open */
export const Advanced: Story = {
  args: { scenario: { ...DEFAULT_SCENARIO, who: ['Holder 1'], shares: { 'Holder 1': 40 }, core: 5000 } },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.click(await canvas.findByRole('button', { name: /^Advanced/ }));
    await userEvent.click(await canvas.findByRole('checkbox', { name: 'Holder 2 merges' }));
    await expect(args.onScenario).toHaveBeenLastCalledWith({ who: ['Holder 1', 'Holder 2'] });
    await userEvent.click(canvas.getByRole('button', { name: 'Clear all' }));
    await expect(args.onScenario).toHaveBeenLastCalledWith({ who: [] });
    await expect(canvas.getByRole('slider', { name: 'Stake Holder 1 merges' })).toHaveValue('40');
    await userEvent.click(canvas.getByRole('switch', { name: "Lido's community module merges" }));
    await expect(args.onScenario).toHaveBeenLastCalledWith({ csm: 'merges' });

    await userEvent.click(canvas.getByRole('tab', { name: /^Core/ }));
    const size = canvas.getByRole('textbox', { name: 'Another core size' });
    await userEvent.clear(size);
    await userEvent.type(size, '99');
    await expect(size).toBeInvalid();
    await expect(args.onScenario).not.toHaveBeenLastCalledWith({ core: 99 });
    await userEvent.type(size, '99');
    await expect(args.onScenario).toHaveBeenLastCalledWith({ core: 9999 });

    await userEvent.click(canvas.getByRole('tab', { name: 'Runs' }));
    fireEvent.input(canvas.getByRole('slider', { name: 'Look at one run' }), { target: { value: '2' } });
    await expect(canvas.getByText('run 2 of 1,000')).toBeVisible();
  },
};

/** Exits outrun everything else, so no validator is left for the core */
export const EveryoneLeaves: Story = {
  args: {
    shown: {
      ...answer(DEFAULT_SCENARIO),
      result: simulate({ ...input, groups: [] }, paramsOf(DEFAULT_SCENARIO, DAY, '2027-01-26'), 'owner', 1),
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByText('At this pace, every validator exits before the fork.')).toBeVisible();
    await expect(canvas.queryByText(/NaN|Infinity/)).toBeNull();
  },
};

/** A link from before the model changed, with a fork before anyone can register a new key */
export const TooEarly: Story = {
  args: { scenario: tooEarly, shown: answer(tooEarly), older: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByText('No validator has a new key by the fork.')).toBeVisible();
    await expect(
      canvas.getByText('This fork comes before registering new keys is due to open, around mid-January.')
    ).toBeVisible();
    await expect(canvas.getByText(/^The model has changed since this link was made/)).toBeVisible();
  },
};

/** The first validators are still loading, so there is nothing to change yet */
export const Loading: Story = {
  args: { shown: null, today: null, day: null, holders: new Map(), largest: [], charted: [], colors: [] },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByRole('button', { name: 'Preset: Half merge' })).toBeDisabled();
    await expect(canvas.getByRole('button', { name: 'Copy link' })).toBeDisabled();
    await expect(canvas.queryByText(/Invalid/)).toBeNull();
  },
};

/** The queue tables can't be read, what stakers did is recorded up to a day before, and the simulation stopped */
export const Unavailable: Story = {
  args: { shown: null, withQueues: false, through: '2026-12-18', failed: true },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByText("Validator queues aren't available")).toBeVisible();
    await expect(canvas.getByText(/^The runs only go by what stakers did up to Dec 18/)).toBeVisible();
    await userEvent.click(canvas.getByRole('button', { name: 'Try again' }));
    await expect(args.onRetry).toHaveBeenCalled();
  },
};
