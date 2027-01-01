import { describe, expect, it } from 'vitest';

import { requestsWindowOf } from './constants';

describe('requestsWindowOf', () => {
  it('opens on 24 hours, and reads the 2y Overview has as all of the history', () => {
    expect(requestsWindowOf(undefined, true)).toBe('24h');
    expect(requestsWindowOf('90d', true)).toBe('90d');
    expect(requestsWindowOf('2y', true)).toBe('all');
  });

  it('opens on 7 days without hourly data, also for a link to 24 hours', () => {
    expect(requestsWindowOf(undefined, false)).toBe('7d');
    expect(requestsWindowOf('24h', false)).toBe('7d');
    expect(requestsWindowOf('30d', false)).toBe('30d');
  });
});
