import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen, userEvent, waitFor } from 'storybook/test';

import { PanelNote } from './PanelNote';
import { SCENE_HEIGHT, SCENE_WIDTH } from './PanelNote.constants';

const meta = {
  title: 'Components/Overlays/PanelNote',
  component: PanelNote,
  decorators: [
    Story => (
      <div className="min-w-150 rounded-sm bg-surface p-6 text-sm font-semibold text-foreground">
        <span className="flex items-center gap-1.5">
          Blocks per day
          <Story />
        </span>
      </div>
    ),
  ],
  args: {
    about: 'the block count',
    steps: [
      { key: 'take', text: 'Take every block of the last 24 hours.' },
      { key: 'count', text: 'Count them.' },
    ],
    doubts: [{ question: 'Why not 7,200?', answer: 'Some slots have no block.' }],
  },
  play: async () => {
    await userEvent.click(await screen.findByRole('button', { name: 'How the block count is worked out' }));
    await waitFor(() => expect(screen.getByText('Count them.')).toBeVisible());
  },
} satisfies Meta<typeof PanelNote>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** A picture of the method, with a button to play it again */
export const WithScene: Story = {
  args: {
    scene: {
      still: <rect width={SCENE_WIDTH} height={SCENE_HEIGHT} rx={4} className="fill-foreground-15" />,
      play: () => [],
    },
  },
};
