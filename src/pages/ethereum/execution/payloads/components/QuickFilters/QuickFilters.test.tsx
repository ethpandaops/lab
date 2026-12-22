import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@/test-utils';
import { QuickFilters } from './QuickFilters';

const props = { currentFilters: {}, onClearFilters: vi.fn(), onOrderChange: vi.fn() };

describe('QuickFilters', () => {
  it.each([
    [60_000_000, '50M+ Gas', 50_000_000],
    [200_000_000, '167M+ Gas', 167_000_000],
  ])('sets the high gas preset from a gas limit of %d', (gasLimit, label, gasUsedMin) => {
    const onApplyPreset = vi.fn();
    render(<QuickFilters {...props} gasLimit={gasLimit} onApplyPreset={onApplyPreset} />);
    fireEvent.click(screen.getByRole('button', { name: label }));
    expect(onApplyPreset).toHaveBeenCalledWith({ gasUsedMin });
  });

  it('disables the high gas preset until the gas limit is known', () => {
    render(<QuickFilters {...props} onApplyPreset={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'High Gas' })).toBeDisabled();
  });
});
