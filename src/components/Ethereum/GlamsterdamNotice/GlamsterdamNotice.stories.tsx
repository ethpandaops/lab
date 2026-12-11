import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';

import { GlamsterdamNotice } from './GlamsterdamNotice';

const hoodi = { epoch: 143616, timestamp: 1797361944, day: '2026-12-15' };

const meta = {
  title: 'Components/Ethereum/GlamsterdamNotice',
  component: GlamsterdamNotice,
  parameters: {
    layout: 'padded',
  },
  tags: ['autodocs'],
  decorators: [
    Story => (
      <div className="min-w-150 rounded-sm bg-surface p-6">
        <Story />
      </div>
    ),
  ],
  args: {
    networkName: 'Hoodi',
    activation: hoodi,
    grain: 'day',
    unscheduled: 'Builders bid for payloads from the Glamsterdam fork on.',
    pending: { title: 'No builder data yet', description: 'Lab has no settled builder bids for Hoodi yet.' },
  },
} satisfies Meta<typeof GlamsterdamNotice>;

export default meta;
type Story = StoryObj<typeof meta>;

/** The fork is scheduled but has no complete day after it */
export const Scheduled: Story = {
  args: { status: 'scheduled' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText('Glamsterdam forks Hoodi on Dec 15, 2026, 7:12 PM UTC')).toBeInTheDocument();
    await expect(canvas.getByText(/Charts start Dec 16 '26/)).toBeInTheDocument();
    await expect(canvas.getByRole('link', { name: 'Fork countdown' })).toBeInTheDocument();
    await expect(await canvas.findByRole('link', { name: /^See it on / })).toBeInTheDocument();
  },
};

/** By the hour, the fork has activated but its hour hasn't ended */
export const ScheduledHourly: Story = {
  args: { status: 'scheduled', grain: 'hour' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText(/Hourly charts start at Dec 15, 2026, 8:00 PM UTC/)).toBeInTheDocument();
  },
};

/** The network doesn't schedule Glamsterdam */
export const Unscheduled: Story = {
  args: { status: 'unscheduled', networkName: 'Mainnet', activation: null },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("Glamsterdam isn't scheduled on Mainnet yet")).toBeInTheDocument();
    await expect(await canvas.findByRole('link', { name: /^See it on / })).toBeInTheDocument();
    await expect(canvas.queryByRole('link', { name: 'Fork countdown' })).not.toBeInTheDocument();
  },
};

/** The page's tables have no rows yet */
export const Pending: Story = {
  args: { status: 'pending' },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText('No builder data yet')).toBeInTheDocument();
  },
};

/** Ready pages render no notice */
export const Ready: Story = {
  args: { status: 'ready' },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).queryByRole('alert')).toBeNull();
  },
};
