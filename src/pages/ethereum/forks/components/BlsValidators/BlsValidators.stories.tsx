import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn } from 'storybook/test';
import { NetworkContext } from '@/contexts/NetworkContext';
import { blsValidatorsHandlers as handlers, blsValidatorsNetwork as network } from '@/test-utils/handlers';
import { freezeNow } from '@/test-utils/time';
import { BlsValidators } from './BlsValidators';

const meta = {
  title: 'Pages/Ethereum/Forks/BlsValidators',
  component: BlsValidators,
  parameters: { layout: 'fullscreen', msw: { handlers: { page: handlers.success } } },
  beforeEach: freezeNow,
  args: { network },
  decorators: [
    Story => (
      <NetworkContext
        value={{ currentNetwork: network, networks: [network], isLoading: false, setCurrentNetwork: fn() }}
      >
        <div className="min-w-150 bg-background p-6">
          <Story />
        </div>
      </NetworkContext>
    ),
  ],
} satisfies Meta<typeof BlsValidators>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Targets for Heze and Izar, and who is left today */
export const Targets: Story = {
  play: async ({ canvas, userEvent }) => {
    await expect(await canvas.findByText("At today's pace: ~32k ETH, 80% of today's")).toBeVisible();
    await userEvent.click(await canvas.findByRole('radio', { name: 'Today' }));
    await expect(canvas.getByText('Silent for 6 months')).toBeVisible();
  },
};

/** A table that can't be read leaves the rest of the page standing */
export const MissingTable: Story = {
  parameters: { msw: { handlers: { page: [handlers.holdersFailure, ...handlers.success] } } },
  play: async ({ canvas }) => {
    await expect(await canvas.findByText("Couldn't load who holds them")).toBeVisible();
  },
};
