import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen, userEvent, waitFor } from 'storybook/test';

import { requestFeesHandlers as handlers } from '@/test-utils/handlers';
import { freezeNow } from '@/test-utils/time';

import { RequestFees } from './RequestFees';

const meta = {
  title: 'Pages/Ethereum/Validators/RequestFees',
  component: RequestFees,
  args: { isLinked: true },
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
    await expect(await screen.findAllByText('1 wei')).toHaveLength(2);
  },
};

export const Spike: Story = {
  parameters: { msw: { handlers: { bounds: handlers.bounds, fees: handlers.spike } } },
  play: async () => {
    await expect(await screen.findAllByText('More ETH than exists')).toHaveLength(2);
  },
};

export const Easing: Story = {
  parameters: { msw: { handlers: { bounds: handlers.bounds, fees: handlers.easing } } },
  play: async () => {
    await expect(await screen.findByText('0.0104 ETH')).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: 'How the request fee is worked out' }));
    await waitFor(() => expect(screen.getByText(/Normal is below/)).toBeVisible());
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
    await expect(await screen.findByText('Request fees now')).toBeVisible();
  },
};
