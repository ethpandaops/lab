import { useMemo, useState, type JSX } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, screen, userEvent } from 'storybook/test';
import { NetworkContext } from '@/contexts/NetworkContext';
import { getRequiredReleases, type StakeCounted } from '@/pages/ethereum/forks/utils/required-releases';
import {
  REQUIRED_RELEASE_ACTIVATES_AT,
  REQUIRED_RELEASE_SINCE,
  requiredReleasesHandlers as handlers,
  requiredReleasesNetwork,
} from '@/test-utils/handlers';
import { freezeNow, NOW_MS } from '@/test-utils/time';
import { ReleaseReadiness } from './ReleaseReadiness';
import type { ReadinessView } from './ReleaseReadiness.types';

function Readiness({
  initialView = 'blocks',
  since = REQUIRED_RELEASE_SINCE,
  activatesAt = REQUIRED_RELEASE_ACTIVATES_AT,
}: {
  initialView?: ReadinessView;
  since?: string;
  activatesAt?: number;
}): JSX.Element {
  const [view, setView] = useState(initialView);
  const [stake, setStake] = useState<StakeCounted>('all');
  const release = useMemo(() => ({ ...getRequiredReleases(requiredReleasesNetwork)[0]!, since }), [since]);
  return (
    <div className="flex flex-col gap-6">
      <ReleaseReadiness
        release={release}
        activatesAt={activatesAt}
        view={view}
        stake={stake}
        onChange={(nextView, nextStake) => {
          setView(nextView);
          setStake(nextStake);
        }}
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

/** After activation: the shares stay as they were in the 12 hours before it */
export const Blocks: Story = {
  parameters: { msw: { handlers: { bounds: handlers.bounds, blocks: handlers.blocks, nodes: handlers.nodes } } },
  play: async ({ canvas }) => {
    await expect(await canvas.findByText('of stake looked updated')).toBeVisible();
  },
};

/** The other view, reached with the toggle */
export const Nodes: Story = {
  parameters: { msw: { handlers: { bounds: handlers.bounds, blocks: handlers.blocks, nodes: handlers.nodes } } },
  play: async ({ canvas }) => {
    await userEvent.click(await canvas.findByRole('radio', { name: 'Nodes' }));
    await expect(await canvas.findAllByText('Version hidden')).toHaveLength(1);
    canvas.getByRole('button', { name: "About what can't be told" }).focus();
    await userEvent.keyboard('{Enter}');
    await expect(await screen.findByText(/46% of blocks that name no client/)).toBeVisible();
    await userEvent.keyboard('{Escape}');
  },
};

/** Eight days before activation, with enough blocks to project the updated share */
export const Projected: Story = {
  args: { since: '2026-09-21', activatesAt: NOW_MS / 1000 + 8 * 86400 },
  parameters: { msw: { handlers: { bounds: handlers.bounds, blocks: handlers.steadyBlocks, nodes: handlers.nodes } } },
  play: async ({ canvas }) => {
    await expect(await canvas.findByText('of stake looks updated')).toBeVisible();
    await expect(canvas.getByRole('slider', { name: 'Day' })).toHaveAttribute(
      'aria-valuetext',
      expect.stringMatching(/^Oct 4: \d+% projected/)
    );
    await userEvent.click(canvas.getByRole('radio', { name: 'Known' }));
    await expect(await canvas.findByText('of known stake looks updated')).toBeVisible();
  },
};

export const Loading: Story = {
  parameters: { msw: { handlers: { bounds: handlers.bounds, blocks: handlers.blocksPending, nodes: handlers.nodes } } },
  play: async ({ canvas }) => {
    await expect(await canvas.findByRole('link', { name: 'v9.0.0' })).toBeVisible();
    await expect(canvas.queryByText('of stake looked updated')).not.toBeInTheDocument();
  },
};

/** No blocks to count, such as a table that has no data yet */
export const Empty: Story = {
  parameters: { msw: { handlers: { bounds: handlers.bounds, blocks: handlers.noBlocks, nodes: handlers.nodes } } },
  play: async ({ canvas }) => {
    await expect(await canvas.findByText('No blocks in this window.')).toBeVisible();
  },
};
