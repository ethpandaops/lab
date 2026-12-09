import { describe, expect, it } from 'vitest';

import { sharePercent, speedupCeiling } from './parallelism';

describe('parallelism helpers', () => {
  it('caps the speedup at one over the largest transaction share', () => {
    expect(speedupCeiling(0.24)).toBe(4.2);
    expect(speedupCeiling(1)).toBe(1);
    expect(speedupCeiling(0)).toBeNull();
    expect(speedupCeiling(undefined)).toBeNull();
  });

  it('shows shares as percents to one decimal', () => {
    expect(sharePercent(0.6912)).toBe(69.1);
    expect(sharePercent(undefined)).toBeNull();
  });
});
