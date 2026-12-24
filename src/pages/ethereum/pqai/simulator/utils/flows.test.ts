import { describe, expect, it } from 'vitest';

import { depositFlow, exitFlow } from './flows';

const eth = (day: string, amount: number): { day: string; gwei: number } => ({ day, gwei: amount * 1e9 });

describe('expected paces', () => {
  it('takes deposits from the last 90 days, and exits halfway between the last month and the last year', () => {
    const moved = [
      eth('2026-12-22', 1e6),
      eth('2026-12-21', 1800),
      eth('2026-11-22', 1200),
      eth('2026-11-21', 6000),
      eth('2026-09-22', 100_000),
      eth('2025-12-22', 256_000),
      eth('2025-12-21', 1e6),
    ];
    expect(depositFlow(moved, '2026-12-21')).toEqual({ lastMonth: 100, expected: 100 });
    expect(exitFlow(moved, '2026-12-21')).toEqual({ lastMonth: 100, expected: 550 });
  });
});
