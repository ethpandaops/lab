import { describe, expect, it } from 'vitest';

import { axisTicks, DAY, formatSpan, groupFromNewest } from './time-axis';

const at = (iso: string): number => Date.parse(iso) / 1000;

describe('formatSpan', () => {
  it('names a day, or the days a longer column covers, with the year on a long axis', () => {
    const from = at('2026-12-28T00:00:00Z');
    expect(formatSpan({ from, to: from + DAY }, 30 * DAY)).toBe('Dec 28');
    expect(formatSpan({ from, to: from + 7 * DAY }, 90 * DAY)).toBe('Dec 28 – Jan 3');
    expect(formatSpan({ from, to: from + 7 * DAY }, 600 * DAY)).toBe('Dec 28 – Jan 3 2027');
  });

  it('gives hours their day, except on an axis of one day', () => {
    const from = new Date(2026, 11, 28, 6).getTime() / 1000;
    expect(formatSpan({ from, to: from + 3600 }, DAY)).toBe('06:00 – 07:00');
    expect(formatSpan({ from, to: from + 6 * 3600 }, 30 * DAY)).toBe('Dec 28, 06:00 – 12:00');
  });
});

describe('groupFromNewest', () => {
  it('leaves the short group at the start', () => {
    expect(groupFromNewest([1, 2, 3, 4, 5], 2)).toEqual([[1], [2, 3], [4, 5]]);
  });
});

describe('axisTicks', () => {
  it('labels days back from the last one, and months with the year each January', () => {
    const to = at('2027-01-01T00:00:00Z');
    expect(axisTicks(to - 7 * DAY, to, false, true).map(tick => tick.label)).toEqual(['Dec 25', 'Dec 27', 'Dec 29']);
    expect(
      axisTicks(at('2026-10-15T00:00:00Z'), at('2027-02-15T00:00:00Z'), false, false).map(tick => tick.label)
    ).toEqual(['Nov', 'Dec', "Jan '27", 'Feb']);
  });
});
