import { describe, expect, it } from 'vitest';

import { fitAxis } from './axis';

describe('fitAxis', () => {
  it('zooms to a small move, keeping it in the bottom of the axis', () => {
    expect(fitAxis(31.85, 33.33, 0.65, 2)).toEqual({ min: 31, max: 35 });
    expect(fitAxis(32.6, 37.4, 0.65, 2)).toEqual({ min: 32, max: 42 });
  });

  it('widens the axis when the floor under the data leaves it too high', () => {
    expect(fitAxis(39.9, 42.8, 0.65, 2)).toEqual({ min: 39, max: 45 });
  });

  it('starts at zero for data from zero, on a span the default five splits evenly', () => {
    expect(fitAxis(0, 40_000_000, 0.65)).toEqual({ min: 0, max: 70_000_000 });
    expect(fitAxis(0, 545_000, 0.65)).toEqual({ min: 0, max: 1_000_000 });
    expect(fitAxis(0, 140, 1)).toEqual({ min: 0, max: 150 });
  });

  it('keeps a flat series flat and stays under the ceiling', () => {
    expect(fitAxis(0, 0, 0.65, 2)).toEqual({ min: 0, max: 4 });
    expect(fitAxis(97, 99, 0.65, 2, 100)).toEqual({ min: 96, max: 100 });
  });

  it('leaves the axis to the chart without a span', () => {
    expect(fitAxis(0, 0, 0.65)).toBeUndefined();
    expect(fitAxis(Infinity, -Infinity, 0.65, 2)).toBeUndefined();
  });
});
