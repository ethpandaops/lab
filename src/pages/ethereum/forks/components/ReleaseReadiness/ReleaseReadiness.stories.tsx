import { useState, type JSX } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent } from 'storybook/test';
import { NetworkContext } from '@/contexts/NetworkContext';
import { getRequiredReleases } from '@/pages/ethereum/forks/utils/required-releases';
import {
  REQUIRED_RELEASE_ACTIVATES_AT,
  requiredReleasesHandlers as handlers,
  requiredReleasesNetwork,
} from '@/test-utils/handlers';
import { freezeNow } from '@/test-utils/time';
import { ReleaseReadiness } from './ReleaseReadiness';
import type { ReadinessView } from './ReleaseReadiness.types';

const release = getRequiredReleases(requiredReleasesNetwork)[0]!;

function Readiness({ initialView = 'blocks' }: { initialView?: ReadinessView }): JSX.Element {
  const [view, setView] = useState(initialView);
  return (
    <div className="flex flex-col gap-6">
      <ReleaseReadiness
        release={release}
        activatesAt={REQUIRED_RELEASE_ACTIVATES_AT}
        view={view}
        onViewChange={setView}
      />
    </div>
  );
}

const meta = {
  title: 'Pages/Ethereum/Forks/ReleaseReadiness',
  component: Readiness,
  parameters: { layout: 'fullscreen' },
  beforeEach: freezeNow,
  decorators: [
    Story => (
      <NetworkContext
        value={{
          currentNetwork: requiredReleasesNetwork,
          networks: [requiredReleasesNetwork],
          isLoading: false,
          setCurrentNetwork: fn(),
        }}
      >
        <div className="min-w-150 bg-background p-6">
          <Story />
        </div>
      </NetworkContext>
    ),
  ],
} satisfies Meta<typeof Readiness>;

export default meta;
type Story = StoryObj<typeof meta>;

/** After activation: the shares stay as they were in the 24 hours before it */
export const Blocks: Story = {
  parameters: { msw: { handlers: { bounds: handlers.bounds, blocks: handlers.blocks } } },
  play: async ({ canvas }) => {
    await expect(await canvas.findByText('of stake had visibly updated')).toBeVisible();
    await expect(canvas.getByText('37.4 points short')).toBeVisible();
  },
};

/** The other view, reached with the toggle */
export const Nodes: Story = {
  parameters: { msw: { handlers: { bounds: handlers.bounds, blocks: handlers.blocks, nodes: handlers.nodes } } },
  play: async ({ canvas }) => {
    await userEvent.click(await canvas.findByRole('button', { name: 'Nodes seen' }));
    await expect(await canvas.findByText('39.0 points short')).toBeVisible();
    await expect(canvas.getByText('Version hidden')).toBeVisible();
  },
};

export const Loading: Story = {
  parameters: { msw: { handlers: { bounds: handlers.bounds, blocks: handlers.blocksPending } } },
  play: async ({ canvas }) => {
    await expect(await canvas.findByRole('link', { name: 'v9.0.0' })).toBeVisible();
    await expect(canvas.queryByText(/points short/)).not.toBeInTheDocument();
  },
};

/** No blocks to count, such as a table that has no data yet */
export const Empty: Story = {
  parameters: { msw: { handlers: { bounds: handlers.bounds, blocks: handlers.noBlocks } } },
  play: async ({ canvas }) => {
    await expect(await canvas.findByText('No blocks in this window.')).toBeVisible();
  },
};
