import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen, userEvent } from 'storybook/test';

import { bucketOutcomes, type OutcomeCount } from '@/pages/ethereum/validators/utils/execution-requests';
import { NOW_MS } from '@/test-utils/time';

import { RequestOutcomes } from './RequestOutcomes';

const NOW = NOW_MS / 1000;
const HOUR = 3600;
const DAY = 86_400;

/** Ordinary requests in every hour or day, with 2,000 junk exits and 1,780 junk consolidations in one of them */
const counts = (starts: number[], burstAt: number): OutcomeCount[] =>
  starts.flatMap((start, i) => [
    { start, request_type: 'exit_request', status: 'applied', request_count: i % 5 },
    { start, request_type: 'consolidation', status: 'applied', request_count: 90 + ((i * 53) % 140) },
    { start, request_type: 'withdrawal_request', status: 'applied', request_count: (i * 7) % 9 },
    { start, request_type: 'switch_to_compounding', status: 'applied', request_count: i % 7 === 0 ? 4 : 0 },
    { start, request_type: 'deposit', status: 'applied', request_count: 10 + ((i * 11) % 30) },
    ...(i === burstAt
      ? [
          { start, type: 'exit_request', reason: 'unknown_validator', count: 2000 },
          { start, type: 'switch_to_compounding', reason: 'unknown_validator', count: 1780 },
          { start, type: 'exit_request', reason: 'already_exiting', count: 3 },
          { start, type: 'exit_request', reason: 'source_address_mismatch', count: 9 },
        ].map(({ type, reason, count }) => ({
          start,
          request_type: type,
          status: 'rejected',
          rejection_reason: reason,
          request_count: count,
        }))
      : []),
  ]);

const hours = Array.from({ length: 22 }, (_, i) => NOW - DAY + i * HOUR);
const today = Math.floor(NOW / DAY) * DAY;
const days = Array.from({ length: 30 }, (_, i) => today - (29 - i) * DAY);

const meta = {
  title: 'Pages/Ethereum/Validators/RequestOutcomes',
  component: RequestOutcomes,
  args: {
    buckets: bucketOutcomes(counts(hours, 14), 'hour', hours),
    decidedUntil: NOW - 2.2 * HOUR,
    from: NOW - DAY,
    to: NOW,
    now: NOW,
  },
  decorators: [
    Story => (
      <div className="bg-background p-4">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof RequestOutcomes>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Hours: Story = {
  play: async () => {
    await expect(await screen.findAllByText('2,000')).not.toHaveLength(0);
    await userEvent.click(screen.getByRole('button', { name: '12 failed' }));
    await expect(screen.getByText("Sender isn't the withdrawal address")).toBeVisible();
  },
};

export const Days: Story = {
  args: {
    buckets: bucketOutcomes(counts(days, 20), 'day', days),
    decidedUntil: NOW - 3 * HOUR,
    from: days[0]!,
    to: today + DAY,
  },
  play: async () => {
    await expect(await screen.findAllByText('Today')).toHaveLength(5);
  },
};

/** The burst is about to leave the 24 hours, where the scale's label would be */
export const JunkAtTheStart: Story = {
  args: { buckets: bucketOutcomes(counts(hours, 1), 'hour', hours) },
  play: async () => {
    const [scale] = await screen.findAllByText('Junk, own scale');
    const [count] = screen.getAllByText('2,000').filter(element => element.tagName === 'text');
    await expect(scale!.getBoundingClientRect().left).toBeGreaterThan(count!.getBoundingClientRect().right);
  },
};

/** One burst decided over three hours: the count goes beside all of them */
export const JunkOverHours: Story = {
  args: {
    buckets: bucketOutcomes(
      [1700, 2000, 900].map((request_count, i) => ({
        start: hours[10 + i]!,
        request_type: 'exit_request',
        status: 'rejected',
        rejection_reason: 'unknown_validator',
        request_count,
      })),
      'hour',
      hours
    ),
  },
  play: async () => {
    const [count] = await screen.findAllByText('2,000');
    const bars = [...document.querySelectorAll('rect.fill-foreground-60')].map(bar => bar.getBoundingClientRect());
    await expect(bars).toHaveLength(3);
    await expect(count!.getBoundingClientRect().right).toBeLessThanOrEqual(Math.min(...bars.map(bar => bar.left)));
  },
};

export const NoJunk: Story = {
  args: { buckets: bucketOutcomes(counts(hours, -1), 'hour', hours) },
  play: async () => {
    await expect(await screen.findAllByText('Now')).toHaveLength(5);
    await expect(screen.queryByText('Junk, own scale')).not.toBeInTheDocument();
  },
};
