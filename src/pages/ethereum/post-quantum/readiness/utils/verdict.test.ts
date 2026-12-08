import { describe, expect, it } from 'vitest';

import { checkSchedule, formatSpan } from './verdict';

const DAY = 86_400;
const NOW = Date.parse('2026-12-07T00:00:00Z') / 1000;
const DUE = { '⅔': '2027-02-15', '75%': '2027-03-15' };
const dueSeconds = (day: string): number => Date.parse(`${day}T00:00:00Z`) / 1000;

describe('checkSchedule', () => {
  const checks = checkSchedule(
    [
      { label: '⅔', share: 2 / 3, atPace: dueSeconds('2027-03-08') },
      { label: '75%', share: 0.75, atPace: dueSeconds('2027-03-01') },
      { label: '90%', share: 0.9, atPace: null },
    ],
    DUE,
    { seconds: NOW, share: 0.49 }
  );

  it('measures how many days the pace arrives after the date, or before it', () => {
    expect(checks.map(c => c.daysLate)).toEqual([21, -14]);
  });

  it('leaves out targets the schedule has no date for', () => {
    expect(checks.map(c => c.label)).toEqual(['⅔', '75%']);
  });

  it('works out the pace that makes each date', () => {
    expect(checks[0]?.neededPerDay).toBeCloseTo((2 / 3 - 0.49) / 70);
  });

  it('has no needed pace once the date has passed', () => {
    const late = checkSchedule([{ label: '⅔', share: 2 / 3, atPace: null }], DUE, {
      seconds: dueSeconds('2027-02-15') + DAY,
      share: 0.6,
    });
    expect(late[0]?.neededPerDay).toBeNull();
    expect(late[0]?.daysLate).toBeNull();
  });
});

describe('formatSpan', () => {
  it('counts days under two weeks and whole weeks from there', () => {
    expect(formatSpan(1)).toBe('1 day');
    expect(formatSpan(-4.4)).toBe('4 days');
    expect(formatSpan(13)).toBe('13 days');
    expect(formatSpan(21)).toBe('3 weeks');
  });
});
