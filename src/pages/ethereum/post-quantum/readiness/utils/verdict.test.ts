import { describe, expect, it } from 'vitest';

import { formatSpan } from './verdict';

describe('formatSpan', () => {
  it('counts days under two weeks and whole weeks from there', () => {
    expect(formatSpan(1)).toBe('1 day');
    expect(formatSpan(-4.4)).toBe('4 days');
    expect(formatSpan(13)).toBe('13 days');
    expect(formatSpan(21)).toBe('3 weeks');
  });
});
