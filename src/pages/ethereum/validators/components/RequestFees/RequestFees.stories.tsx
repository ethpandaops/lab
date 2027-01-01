import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen, userEvent, waitFor } from 'storybook/test';

import { requestFeesHandlers as handlers } from '@/test-utils/handlers';
import { freezeNow } from '@/test-utils/time';

import { RequestFees } from './RequestFees';

const meta = {
  title: 'Pages/Ethereum/Validators/RequestFees',
  component: RequestFees,
  args: { days: 1 },
  // The preview's bounds have no request counts, so the stories fetch their own
  parameters: { hydration: false },
  beforeEach: freezeNow,
  decorators: [
    Story => (
      <div className="bg-background p-4">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof RequestFees>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Quiet: Story = {
  parameters: { msw: { handlers: { bounds: handlers.bounds, fees: handlers.quiet } } },
  play: async () => {
    await expect(await screen.findAllByText('Never expensive')).toHaveLength(2);
  },
};

export const Spike: Story = {
  parameters: { msw: { handlers: { bounds: handlers.bounds, fees: handlers.spike } } },
  play: async () => {
    await expect(await screen.findAllByText(/Expensive since/)).toHaveLength(2);
  },
};

export const Easing: Story = {
  parameters: { msw: { handlers: { bounds: handlers.bounds, fees: handlers.easing } } },
  play: async () => {
    await expect(await screen.findByText('0.0104 ETH')).toBeVisible();
    const graph = await screen.findByRole('slider');
    graph.focus();
    await userEvent.keyboard('{ArrowLeft}');
    await waitFor(() => expect(screen.getAllByText('Consolidations').length).toBeGreaterThan(0));
    await userEvent.keyboard('{Escape}');
    await userEvent.click(screen.getByRole('button', { name: 'How the request fee is worked out' }));
    await waitFor(() => expect(screen.getByText(/Normal is below/)).toBeVisible());
  },
};

/** The peak is at the left edge: its time stays in the graph, on the line below the label up there */
export const SpikeAtTheStart: Story = {
  parameters: { msw: { handlers: { bounds: handlers.bounds, fees: handlers.leaving } } },
  play: async () => {
    const ceiling = (await screen.findByText('More ETH than exists')).getBoundingClientRect();
    const graph = (await screen.findByRole('slider')).getBoundingClientRect();
    const [time] = screen.getAllByText(/^\d\d:\d\d$/).filter(text => text.closest('g')?.getAttribute('paint-order'));
    const peak = time!.getBoundingClientRect();
    await expect(peak.left).toBeGreaterThan(graph.left);
    await expect(peak.top).toBeGreaterThanOrEqual(ceiling.bottom - 2);
  },
};

export const SevenDays: Story = {
  args: { days: 7 },
  parameters: { msw: { handlers: { bounds: handlers.bounds, fees: handlers.easing } } },
  play: async () => {
    await expect(await screen.findAllByText(/Expensive on/)).toHaveLength(2);
  },
};

export const ThirtyDays: Story = {
  args: { days: 30 },
  parameters: { msw: { handlers: { bounds: handlers.bounds, fees: handlers.quiet, hours: handlers.hourly } } },
  play: async () => {
    await expect(await screen.findByText(/^Highest per/)).toBeVisible();
  },
};

export const All: Story = {
  args: { days: null },
  parameters: { msw: { handlers: { bounds: handlers.bounds, fees: handlers.spike, days: handlers.daily } } },
  play: async () => {
    await expect(await screen.findByText(/^Highest per/)).toBeVisible();
  },
};

export const OutOfDate: Story = {
  parameters: { msw: { handlers: { bounds: handlers.bounds, fees: handlers.stale } } },
  play: async () => {
    await expect(await screen.findByText('25m old')).toBeVisible();
  },
};

export const Failed: Story = {
  parameters: { msw: { handlers: { bounds: handlers.bounds, fees: handlers.failure } } },
  play: async () => {
    await expect(await screen.findByText(/Could not load the fees/)).toBeVisible();
  },
};

export const Loading: Story = {
  parameters: { msw: { handlers: { bounds: handlers.bounds, fees: handlers.pending } } },
  play: async () => {
    await expect(await screen.findByText('Request fees')).toBeVisible();
  },
};
