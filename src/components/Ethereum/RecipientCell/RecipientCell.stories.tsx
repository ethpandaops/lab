import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';

import { RecipientCell } from './RecipientCell';

const meta = {
  title: 'Components/Ethereum/RecipientCell',
  component: RecipientCell,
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
} satisfies Meta<typeof RecipientCell>;

export default meta;
type Story = StoryObj<typeof meta>;

/** A contract with a known owner: the owner over the shortened address */
export const KnownOwner: Story = {
  args: {
    address: '0x0820f975ce90ee5c508657f0c58b71d1fcc85ce0',
    owner: { contract_address: '0x0820f975ce90ee5c508657f0c58b71d1fcc85ce0', account_owner: 'Uniswap' },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText('Uniswap')).toBeInTheDocument();
    await expect(canvas.getByRole('link')).toHaveAttribute(
      'href',
      '/ethereum/contracts/0x0820f975ce90ee5c508657f0c58b71d1fcc85ce0'
    );
  },
};

/** An address without a known owner */
export const UnknownOwner: Story = {
  args: { address: '0x956962c34687a954e611a83619abaa37ce6bc78a' },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText('0x956962c3…ce6bc78a')).toBeInTheDocument();
  },
};

/** An empty recipient is a contract creation */
export const ContractCreation: Story = {
  args: { address: '' },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText('Contract creation')).toBeInTheDocument();
  },
};
