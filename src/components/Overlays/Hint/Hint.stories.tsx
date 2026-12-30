import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen, userEvent } from 'storybook/test';
import { Hint } from './Hint';

const meta = {
  title: 'Components/Overlays/Hint',
  component: Hint,
  decorators: [
    Story => (
      <div className="min-w-150 rounded-sm bg-surface p-6 text-sm text-foreground">
        <Story />
      </div>
    ),
  ],
  tags: ['autodocs'],
  args: { about: 'finality', children: 'A block is final once two thirds of the stake vote for it.' },
} satisfies Meta<typeof Hint>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Opens on a click, a tap or Enter, and closes on Escape */
export const Default: Story = {
  play: async ({ canvas }) => {
    canvas.getByRole('button', { name: 'About finality' }).focus();
    await userEvent.keyboard('{Enter}');
    await expect(await screen.findByText(/two thirds of the stake/)).toBeVisible();
    await userEvent.keyboard('{Escape}');
  },
};

/** Beside a chart whose colours should stand out */
export const Neutral: Story = { args: { tone: 'neutral' } };

/** The label itself opens it, where a row has no room for an icon */
export const WithLabel: Story = { args: { label: 'Finality' } };
