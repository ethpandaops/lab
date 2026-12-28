import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@/test-utils';
import { QuickFilters } from './QuickFilters';

const props = { currentFilters: {}, onClearFilters: vi.fn(), onOrderChange: vi.fn(), hasReferenceNodes: true };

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

  it('turns the reference node filter, on by default, off where the network has some', () => {
    const onApplyPreset = vi.fn();
    render(<QuickFilters {...props} onApplyPreset={onApplyPreset} />);
    fireEvent.click(screen.getByRole('button', { name: 'Reference' }));
    expect(onApplyPreset).toHaveBeenCalledWith({ referenceNodes: false });
  });

  it('waits to find out whether the network has reference nodes', () => {
    render(<QuickFilters {...props} referenceNodesLoading onApplyPreset={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Reference' })).toBeDisabled();
  });

  it('says so instead of offering the reference node filter where the network has none', () => {
    render(<QuickFilters {...props} hasReferenceNodes={false} onApplyPreset={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'No reference nodes' })).toBeDisabled();
  });

  it('lets a link that asks for reference nodes be turned off where the network has none', () => {
    const onApplyPreset = vi.fn();
    render(
      <QuickFilters
        {...props}
        currentFilters={{ referenceNodes: true }}
        hasReferenceNodes={false}
        onApplyPreset={onApplyPreset}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Reference' }));
    expect(onApplyPreset).toHaveBeenCalledWith({ referenceNodes: false });
  });
});
