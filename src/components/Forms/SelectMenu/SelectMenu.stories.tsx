import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fireEvent, screen, userEvent, waitFor } from 'storybook/test';
import { useState } from 'react';
import { SelectMenu } from './SelectMenu';
import type { SelectMenuOption } from './SelectMenu.types';
import { GlobeAltIcon, UserIcon, CogIcon } from '@heroicons/react/16/solid';

const meta: Meta = {
  title: 'Components/Forms/SelectMenu',
  component: SelectMenu,
  parameters: {
    layout: 'centered',
  },
  decorators: [
    Story => (
      <div className="min-w-80 rounded-lg bg-surface p-6">
        <Story />
      </div>
    ),
  ],
  tags: ['autodocs'],
};

export default meta;
type Story = StoryObj;

interface Country {
  code: string;
  name: string;
}

const unitedStates: Country = { code: 'us', name: 'United States' };

const countries: SelectMenuOption<Country>[] = [
  { value: unitedStates, label: 'United States' },
  { value: { code: 'ca', name: 'Canada' }, label: 'Canada' },
  { value: { code: 'mx', name: 'Mexico' }, label: 'Mexico' },
  { value: { code: 'uk', name: 'United Kingdom' }, label: 'United Kingdom' },
  { value: { code: 'de', name: 'Germany' }, label: 'Germany' },
];

const countriesWithIcons: SelectMenuOption<Country>[] = countries.map(country => ({
  ...country,
  icon: <GlobeAltIcon className="size-5 text-primary" />,
}));

/**
 * Default select menu with label
 */
export const Default: Story = {
  render: () => {
    const [selected, setSelected] = useState(unitedStates);
    return <SelectMenu value={selected} onChange={setSelected} options={countries} showLabel label="Country" />;
  },
};

/**
 * Open, with the pointer on another option: the hovered option gets a wash, and only the selected one is primary
 * with a check
 */
export const OpenWithHover: Story = {
  render: () => {
    const [selected, setSelected] = useState(unitedStates);
    return <SelectMenu value={selected} onChange={setSelected} options={countries} showLabel label="Country" />;
  },
  play: async ({ canvas }) => {
    await userEvent.click(canvas.getByRole('button'));
    const selectedOption = await screen.findByRole('option', { name: 'United States' });
    const hovered = screen.getByRole('option', { name: 'Canada' });
    // Opening focuses the selected option once the menu has mounted; hover only after that
    await waitFor(() => expect(selectedOption).toHaveAttribute('data-focus'));
    await userEvent.hover(hovered);
    // Headless UI moves focus only on a pointer move whose screen position changed, which user-event's hover never sends
    fireEvent.pointerMove(hovered, { screenX: 5, screenY: 5 });
    await expect(selectedOption).toHaveAttribute('aria-selected', 'true');
    await expect(hovered).toHaveAttribute('aria-selected', 'false');
    await expect(hovered).toHaveAttribute('data-focus');
    await expect(selectedOption.querySelector('[data-testid="select-menu-check"]')).toBeVisible();
    await expect(hovered.querySelector('[data-testid="select-menu-check"]')).toBeNull();
    await Promise.all(hovered.getAnimations().map(animation => animation.finished));
    await expect(getComputedStyle(hovered).color).not.toBe(getComputedStyle(selectedOption).color);
  },
};

/**
 * Select menu without label
 */
export const WithoutLabel: Story = {
  render: () => {
    const [selected, setSelected] = useState(unitedStates);
    return <SelectMenu value={selected} onChange={setSelected} options={countries} />;
  },
};

/**
 * Select menu with icons
 */
export const WithIcons: Story = {
  render: () => {
    const [selected, setSelected] = useState(unitedStates);
    return (
      <SelectMenu value={selected} onChange={setSelected} options={countriesWithIcons} showLabel label="Country" />
    );
  },
};

/**
 * Disabled select menu
 */
export const Disabled: Story = {
  render: () => {
    const [selected, setSelected] = useState(unitedStates);
    return (
      <SelectMenu value={selected} onChange={setSelected} options={countries} showLabel label="Country" disabled />
    );
  },
};

type Role = 'admin' | 'user' | 'guest';

const roles: SelectMenuOption<Role>[] = [
  { value: 'admin', label: 'Administrator', icon: <CogIcon className="size-5 text-primary" /> },
  { value: 'user', label: 'User', icon: <UserIcon className="size-5 text-secondary" /> },
  { value: 'guest', label: 'Guest', icon: <UserIcon className="size-5 text-muted" /> },
];

/**
 * Select menu with different icons
 */
export const DifferentIcons: Story = {
  render: () => {
    const [selected, setSelected] = useState<Role>('user');
    return <SelectMenu value={selected} onChange={setSelected} options={roles} showLabel label="Role" />;
  },
};

/**
 * Select menu with rounded corners
 */
export const Rounded: Story = {
  render: () => {
    const [selected, setSelected] = useState(unitedStates);
    return <SelectMenu value={selected} onChange={setSelected} options={countries} showLabel label="Country" rounded />;
  },
};

/**
 * Comparison between rounded and sharp corners
 */
export const RoundedComparison: Story = {
  render: () => {
    const [selectedSharp, setSelectedSharp] = useState(unitedStates);
    const [selectedRounded, setSelectedRounded] = useState(unitedStates);
    return (
      <div className="flex flex-col gap-6">
        <div>
          <h3 className="mb-2 font-semibold text-foreground">Sharp Corners (Default)</h3>
          <SelectMenu value={selectedSharp} onChange={setSelectedSharp} options={countries} showLabel label="Country" />
        </div>
        <div>
          <h3 className="mb-2 font-semibold text-foreground">Rounded Corners</h3>
          <SelectMenu
            value={selectedRounded}
            onChange={setSelectedRounded}
            options={countries}
            showLabel
            label="Country"
            rounded
          />
        </div>
      </div>
    );
  },
};
