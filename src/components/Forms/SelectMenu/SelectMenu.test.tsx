import { describe, expect, it, vi } from 'vitest';

import { fireEvent, render, screen } from '@/test-utils';

import { SelectMenu } from './SelectMenu';

const options = [
  { value: 'exit', label: 'Exits' },
  { value: 'partial', label: 'Partial withdrawals' },
  { value: 'switch', label: 'Switch to 0x02' },
];

describe('SelectMenu', () => {
  // jsdom has no styles, so the OpenWithHover story checks the hover wash in Chromium
  it('marks only the selected option with a check', async () => {
    render(<SelectMenu value="exit" onChange={vi.fn()} options={options} />);
    fireEvent.click(screen.getByRole('button', { name: 'Exits' }));

    const selected = await screen.findByRole('option', { name: 'Exits' });
    expect(selected).toHaveAttribute('aria-selected', 'true');
    expect(screen.getAllByTestId('select-menu-check')).toHaveLength(1);
    expect(selected).toContainElement(screen.getByTestId('select-menu-check'));
  });

  it('keeps the check on an option that is both selected and focused', async () => {
    render(<SelectMenu value="partial" onChange={vi.fn()} options={options} />);
    fireEvent.click(screen.getByRole('button', { name: 'Partial withdrawals' }));

    // Opening the menu puts focus on the selected option
    const selected = await screen.findByRole('option', { name: 'Partial withdrawals' });

    expect(selected).toHaveAttribute('data-focus');
    expect(selected).toContainElement(screen.getByTestId('select-menu-check'));
  });

  it('calls onChange with the picked value', async () => {
    const onChange = vi.fn();
    render(<SelectMenu value="exit" onChange={onChange} options={options} />);
    fireEvent.click(screen.getByRole('button', { name: 'Exits' }));
    fireEvent.click(await screen.findByRole('option', { name: 'Switch to 0x02' }));
    expect(onChange).toHaveBeenCalledWith('switch');
  });
});
