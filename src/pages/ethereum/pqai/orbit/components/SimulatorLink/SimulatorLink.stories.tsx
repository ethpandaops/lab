import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';

import { getDataVizColors } from '@/utils';

import { SimulatorLink } from './SimulatorLink';

const { CHART_CATEGORICAL_COLORS } = getDataVizColors();

const meta = {
  title: 'Pages/Ethereum/PQAI/Orbit/SimulatorLink',
  component: SimulatorLink,
  args: {
    segments: [0.35, 0.28, 0.09, 0.28].map((share, i) => ({
      key: String(i),
      share,
      color: CHART_CATEGORICAL_COLORS[i] ?? '',
    })),
    view: { by: 'organisation', splitBy: 'operator_organisation', split: [] },
  },
  decorators: [
    Story => (
      <div className="min-w-150 bg-surface px-5 py-3">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof SimulatorLink>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Opens on the view the page counts by, with the simulator's current defaults rather than those of older links */
export const ByOrganisation: Story = {
  play: async ({ canvas }) => {
    const link = canvas.getByRole('link', { name: /Open the simulator/ });
    await expect(link).toHaveAttribute('href', '/ethereum/pqai/simulator?v=3&by=organisation');
  },
};

export const LidoSplit: Story = {
  args: { view: { by: 'organisation', splitBy: 'operator_organisation', split: ['lido', 'bitmine'] } },
  play: async ({ canvas }) => {
    const link = canvas.getByRole('link', { name: /Open the simulator/ });
    await expect(link).toHaveAttribute('href', '/ethereum/pqai/simulator?v=3&lido=split&by=organisation');
  },
};
