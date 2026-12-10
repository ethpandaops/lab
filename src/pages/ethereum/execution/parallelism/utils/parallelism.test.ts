import { describe, expect, it } from 'vitest';

import { sharePercent } from './parallelism';

describe('parallelism helpers', () => {
  it('shows shares as percents to one decimal', () => {
    expect(sharePercent(0.6912)).toBe(69.1);
    expect(sharePercent(0)).toBe(0);
    expect(sharePercent(undefined)).toBeNull();
  });
});
