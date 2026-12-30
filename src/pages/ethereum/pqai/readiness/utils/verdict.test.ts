import { describe, expect, it } from 'vitest';

import type { CapacityDay } from './capacity';
import type { Threshold } from './projection';
import { formatSpan, limitDetail } from './verdict';

describe('formatSpan', () => {
  it('counts days under two weeks and whole weeks from there', () => {
    expect(formatSpan(1)).toBe('1 day');
    expect(formatSpan(-4.4)).toBe('4 days');
    expect(formatSpan(13)).toBe('13 days');
    expect(formatSpan(21)).toBe('3 weeks');
  });
});

describe('limitDetail', () => {
  const at = (date: string): number => Date.parse(`${date}T00:00:00Z`) / 1000;
  const latest: CapacityDay = { day: '2026-12-29', booked: 1, moved: 0.334, onto: 0.3, merged: 0.034, waitDays: 2 };
  const next: Threshold = {
    label: '⅔',
    share: 2 / 3,
    remainingEth: 1,
    atPace: at('2027-03-10'),
    atChurn: at('2027-02-10'),
    daysBehind: 28,
  };

  it('never sets a full limit against a faster one', () => {
    const detail = limitDetail({ ...latest, moved: 1 }, '2026-12-09', next, '30d pace');
    expect(detail).toBe(
      "Consolidations have used the whole daily limit since Dec 9 '26. The median wait for those that joined on Dec 29 '26 is 2.0 days. If the limit stays full, ⅔ of stake is on 0x02 by Feb 10, 2027."
    );
  });

  it('says how much sooner the whole limit gets there when churn is left over', () => {
    expect(limitDetail(latest, null, next, '30d pace')).toBe(
      "Consolidations used 33% of the daily limit on Dec 29 '26. At the 30d pace, ⅔ of stake is on 0x02 by Mar 10, 2027. Using the whole limit would get there by Feb 10, 2027, 4 weeks sooner."
    );
  });

  it('leaves the whole limit out when it gets there no sooner', () => {
    expect(limitDetail(latest, null, { ...next, atChurn: at('2027-03-10'), daysBehind: 0 }, '30d pace')).toBe(
      "Consolidations used 33% of the daily limit on Dec 29 '26. At the 30d pace, ⅔ of stake is on 0x02 by Mar 10, 2027."
    );
  });

  it('copes with a pace that never gets there and with no threshold left', () => {
    expect(limitDetail(latest, null, { ...next, atPace: null, daysBehind: null }, '30d pace')).toContain(
      'At the 30d pace, ⅔ of stake never reaches 0x02. Using the whole limit would get there by Feb 10, 2027.'
    );
    expect(limitDetail(latest, null, undefined, '30d pace')).toBe(
      "Consolidations used 33% of the daily limit on Dec 29 '26."
    );
  });
});
