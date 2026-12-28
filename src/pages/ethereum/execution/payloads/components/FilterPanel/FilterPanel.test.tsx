import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@/test-utils';
import { FilterPanel } from './FilterPanel';

const props = { onClearAll: vi.fn(), hasReferenceNodes: false };

describe('FilterPanel on a network without reference nodes', () => {
  it('says every node is shown, without a toggle', () => {
    render(<FilterPanel {...props} filters={{}} onFiltersChange={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Filters' }));
    expect(screen.getByText(/so every Xatu node is shown/)).toBeInTheDocument();
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
  });

  it('lets a link that asks for reference nodes be turned off, and says what each choice shows', () => {
    const onFiltersChange = vi.fn();
    render(<FilterPanel {...props} filters={{ referenceNodes: true }} onFiltersChange={onFiltersChange} />);
    fireEvent.click(screen.getByRole('button', { name: /^Filters/ }));
    const toggle = screen.getByRole('switch');
    expect(toggle).toBeChecked();
    expect(screen.getByText(/leaves nothing to show/)).toBeInTheDocument();

    fireEvent.click(toggle);
    expect(toggle).toBeInTheDocument();
    expect(toggle).not.toBeChecked();
    expect(screen.getByText(/so every Xatu node is shown/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Apply Filters' }));
    expect(onFiltersChange).toHaveBeenCalledWith({ referenceNodes: false });
  });
});
