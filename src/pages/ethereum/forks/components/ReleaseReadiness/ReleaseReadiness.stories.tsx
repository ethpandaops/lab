import { useMemo, useState, type JSX } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, screen, userEvent, waitFor } from 'storybook/test';
import { NetworkContext } from '@/contexts/NetworkContext';
import { getRequiredReleases, type StakeCounted } from '@/pages/ethereum/forks/utils/required-releases';
import type { GroupedBy } from '@/pages/ethereum/forks/utils/stake-groups';
import {
  REQUIRED_RELEASE_ACTIVATES_AT,
  REQUIRED_RELEASE_SINCE,
  requiredReleasesHandlers as handlers,
  requiredReleasesNetwork,
} from '@/test-utils/handlers';
import { freezeNow, NOW_MS } from '@/test-utils/time';
import { ReleaseReadiness } from './ReleaseReadiness';

function Readiness({
  since = REQUIRED_RELEASE_SINCE,
  activatesAt = REQUIRED_RELEASE_ACTIVATES_AT,
}: {
  since?: string;
  activatesAt?: number;
}): JSX.Element {
  const [stake, setStake] = useState<StakeCounted>('all');
  const [by, setBy] = useState<GroupedBy>('client');
  const release = useMemo(() => ({ ...getRequiredReleases(requiredReleasesNetwork)[0]!, since }), [since]);
  return (
    <div className="flex flex-col gap-6">
      <ReleaseReadiness
        release={release}
        activatesAt={activatesAt}
        stake={stake}
        onStakeChange={setStake}
        by={by}
        onByChange={setBy}
      />
    </div>
  );
}

const common = {
  nodes: handlers.nodes,
  operators: handlers.operators,
  operatorStakeDay: handlers.operatorStakeDay,
  operatorStake: handlers.operatorStake,
  operatorNames: handlers.operatorNames,
};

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
  parameters: { msw: { handlers: { bounds: handlers.bounds, blocks: handlers.blocks, ...common } } },
  play: async ({ canvas }) => {
    await expect(await canvas.findByText('of stake looked updated')).toBeVisible();
  },
};

/** Leaves out what can't be told, reached with the switch; the info button works by keyboard */
export const Known: Story = {
  parameters: { msw: { handlers: { bounds: handlers.bounds, blocks: handlers.blocks, ...common } } },
  play: async ({ canvas }) => {
    await expect(await canvas.findByText('About 14% going by nodes')).toBeVisible();
    canvas.getByRole('button', { name: 'About these numbers' }).focus();
    await userEvent.keyboard('{Enter}');
    await expect(await screen.findByText(/By nodes: those seen on Dec 31/)).toBeVisible();
    await userEvent.keyboard('{Escape}');
    await userEvent.click(canvas.getByRole('radio', { name: 'Known stake' }));
    await expect(await canvas.findByText('of known stake looked updated')).toBeVisible();
    await expect(canvas.queryByText(/going by nodes/)).not.toBeInTheDocument();
  },
};

/** The same blocks by who runs the validators; a group's shares open by keyboard */
export const Operators: Story = {
  parameters: { msw: { handlers: { bounds: handlers.bounds, blocks: handlers.blocks, ...common } } },
  play: async ({ canvas }) => {
    await userEvent.click(await canvas.findByRole('radio', { name: 'By operator' }));
    (await canvas.findByRole('button', { name: /^Coinbase: / })).focus();
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(screen.getByText('33.0% of stake')).toBeVisible());
  },
};

/** Eight days before activation, with enough blocks to project the updated share */
export const Projected: Story = {
  args: { since: '2026-09-21', activatesAt: NOW_MS / 1000 + 8 * 86400 },
  parameters: { msw: { handlers: { bounds: handlers.bounds, blocks: handlers.steadyBlocks, ...common } } },
  play: async ({ canvas }) => {
    await expect(await canvas.findByText('of stake looks updated')).toBeVisible();
    await expect(canvas.getByRole('slider', { name: 'Updated share by day' })).toHaveAttribute(
      'aria-valuetext',
      expect.stringMatching(/^Oct 4: \d+% projected/)
    );
    await userEvent.click(canvas.getByRole('radio', { name: 'Known stake' }));
    await expect(await canvas.findByText('of known stake looks updated')).toBeVisible();
  },
};

export const Loading: Story = {
  parameters: { msw: { handlers: { bounds: handlers.bounds, blocks: handlers.blocksPending, ...common } } },
  play: async ({ canvas }) => {
    await expect(await canvas.findByRole('link', { name: 'v9.0.0' })).toBeVisible();
    await expect(canvas.queryByText('of stake looked updated')).not.toBeInTheDocument();
  },
};

/** No blocks to count, such as a table that has no data yet */
export const Empty: Story = {
  parameters: { msw: { handlers: { bounds: handlers.bounds, blocks: handlers.noBlocks, ...common } } },
  play: async ({ canvas }) => {
    await expect(await canvas.findByText('No blocks in this window.')).toBeVisible();
  },
};
