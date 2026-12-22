import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@/test-utils';
import { GasTooltip } from './GasTooltip';
import type { GasTooltipProps } from './GasTooltip.types';

function explanation(props: GasTooltipProps): string {
  render(<GasTooltip {...props} />);
  fireEvent.mouseEnter(screen.getByRole('button'));
  return screen.getByRole('tooltip').textContent ?? '';
}

describe('GasTooltip', () => {
  it.each<[string, GasTooltipProps, string]>([
    ['a transaction', { type: 'intrinsic' }, '21,000 base + calldata'],
    ['a contract creation', { type: 'intrinsic', isContractCreation: true }, '21,000 base + 32,000 contract creation'],
    ['a block', { type: 'intrinsic', context: 'block' }, 'a base cost (21,000)'],
    ['a transaction from Glamsterdam', { type: 'intrinsic', isGlamsterdam: true }, '12,000 base + 3,000 to call'],
    [
      'a contract creation from Glamsterdam',
      { type: 'intrinsic', isContractCreation: true, isGlamsterdam: true },
      '12,000 base + 12,000 contract creation',
    ],
    [
      'a block from Glamsterdam',
      { type: 'intrinsic', context: 'block', isGlamsterdam: true },
      'a base cost (12,000 to 24,000)',
    ],
  ])('explains the intrinsic gas of %s at its fork’s prices', (_, props, expected) => {
    expect(explanation(props)).toContain(expected);
  });

  it.each([
    ['the left edge', 60, 8],
    ['the middle', 195, 51],
    ['the right edge', 380, 94],
  ])('stays on a phone screen beside an icon near %s', (_, icon, left) => {
    vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(390);
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(icon - 8, 400, 16, 16));
    explanation({ type: 'intrinsic' });

    expect(screen.getByRole('tooltip')).toHaveStyle({ left: `${left}px`, width: '288px' });
    vi.restoreAllMocks();
  });

  it('says what the block gas limit counts from Glamsterdam', () => {
    expect(explanation({ type: 'receipt', context: 'block', isGlamsterdam: true })).toContain(
      'the larger of their execution gas and state gas'
    );
  });
});
