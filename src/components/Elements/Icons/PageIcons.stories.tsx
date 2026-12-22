import type { Meta, StoryObj } from '@storybook/react-vite';
import {
  BlockAccessListsIcon,
  BuildersIcon,
  EpochBoundaryIcon,
  ForksIcon,
  StateExpiryIcon,
  StateGrowthIcon,
} from './PageIcons';

const ICONS = [
  { name: 'Forks', Icon: ForksIcon },
  { name: 'Builders', Icon: BuildersIcon },
  { name: 'Epoch Boundary', Icon: EpochBoundaryIcon },
  { name: 'Block Access Lists', Icon: BlockAccessListsIcon },
  { name: 'State Growth', Icon: StateGrowthIcon },
  { name: 'State Expiry', Icon: StateExpiryIcon },
];

const meta = {
  title: 'Components/Elements/Icons/PageIcons',
  decorators: [
    Story => (
      <div className="min-w-150 rounded-sm bg-surface p-6">
        <Story />
      </div>
    ),
  ],
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * Each icon at the sidebar's 16px, in the default and active colours, and enlarged.
 */
export const Default: Story = {
  render: () => (
    <ul className="space-y-3 text-sm text-foreground">
      {ICONS.map(({ name, Icon }) => (
        <li key={name} className="flex items-center gap-4">
          <Icon className="size-4 text-muted" />
          <Icon className="size-4 text-primary" />
          <Icon className="size-12 text-muted" />
          <span>{name}</span>
        </li>
      ))}
    </ul>
  ),
};
