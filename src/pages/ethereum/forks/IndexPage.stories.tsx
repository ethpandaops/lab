import type { JSX } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn } from 'storybook/test';
import { NetworkContext } from '@/contexts/NetworkContext';
import type { Network } from '@/hooks/useConfig';
import { requiredReleasesNetwork } from '@/test-utils/handlers';
import { freezeNow } from '@/test-utils/time';
import { IndexPage } from './IndexPage';

const mainnet: Network = {
  ...requiredReleasesNetwork,
  forks: {
    consensus: {
      altair: { epoch: 74240 },
      bellatrix: { epoch: 144896 },
      capella: { epoch: 194048 },
      deneb: { epoch: 269568 },
      electra: { epoch: 364032 },
      fulu: { epoch: 411392 },
    },
  },
  blob_schedule: [
    { epoch: 412672, max_blobs_per_block: 15 },
    { epoch: 419072, max_blobs_per_block: 21 },
  ],
};

function ForksPage({ network }: { network: Network | null }): JSX.Element {
  return (
    <NetworkContext
      value={{
        currentNetwork: network,
        networks: [mainnet],
        isLoading: network === null,
        setCurrentNetwork: fn(),
      }}
    >
      <IndexPage />
    </NetworkContext>
  );
}

const meta = {
  title: 'Pages/Ethereum/Forks/IndexPage',
  component: ForksPage,
  args: { network: mainnet },
  parameters: { layout: 'fullscreen' },
  beforeEach: freezeNow,
  decorators: [
    Story => (
      <div className="min-w-150 bg-background p-6">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ForksPage>;

export default meta;
type Story = StoryObj<typeof meta>;

/** A required client update is next */
export const RequiredUpdateNext: Story = {
  play: async ({ canvas }) => {
    await expect(await canvas.findByRole('link', { name: 'Do I need to update?' })).toHaveAttribute(
      'href',
      expect.stringContaining('/ethereum/forks/eip-8560')
    );
    await expect(canvas.getByRole('link', { name: 'Fusaka: live for 10 months' })).toBeVisible();
  },
};

/** A fork is scheduled after the required update, so both are up next */
export const ForkScheduled: Story = {
  args: {
    network: {
      ...mainnet,
      forks: { consensus: { ...mainnet.forks.consensus, gloas: { epoch: 520000 } } },
    },
  },
  play: async ({ canvas }) => {
    await expect(await canvas.findByRole('link', { name: 'Glamsterdam: upcoming' })).toBeVisible();
    await expect(canvas.getAllByText('Upcoming')).toHaveLength(2);
  },
};

/** Every fork at genesis, as on a devnet: nothing is next, and there is no history to draw */
export const AllAtGenesis: Story = {
  args: {
    network: {
      ...mainnet,
      name: 'glamsterdam-devnet-8',
      forks: { consensus: { electra: { epoch: 0 }, fulu: { epoch: 0 }, gloas: { epoch: 0 } } },
      blob_schedule: [{ epoch: 0, max_blobs_per_block: 21 }],
    },
  },
  play: async ({ canvas }) => {
    await expect(await canvas.findByText('Live now')).toBeVisible();
    await expect(canvas.queryByText('Up next')).not.toBeInTheDocument();
    await expect(canvas.queryByRole('list', { name: 'How long each fork was live' })).not.toBeInTheDocument();
  },
};

export const Loading: Story = {
  args: { network: null },
  play: async ({ canvas }) => {
    await expect(await canvas.findByText('Fork timeline')).toBeVisible();
    await expect(canvas.queryByText('Date')).not.toBeInTheDocument();
  },
};
