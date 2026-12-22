import { describe, expect, it } from 'vitest';

import { requestsWindowOf, requestTypeOf, requestTypeSearchSchema } from './constants';

describe('requestTypeSearchSchema', () => {
  it('reads the short type values and the table names older links used', () => {
    const typeOf = (type: unknown): string => requestTypeOf(requestTypeSearchSchema.parse(type));
    expect(typeOf('partial')).toBe('withdrawal_request');
    expect(typeOf('withdrawal_request')).toBe('withdrawal_request');
    expect(typeOf('switch_to_compounding')).toBe('switch_to_compounding');
    expect(typeOf('consolidation')).toBe('consolidation');
    expect(typeOf('deposit')).toBe('deposit');
    expect(typeOf(undefined)).toBe('exit_request');
    expect(typeOf('nonsense')).toBe('exit_request');
  });
});

describe('requestsWindowOf', () => {
  it('opens on 30 days, and reads the 2y Overview has as all of the history', () => {
    expect(requestsWindowOf(undefined)).toBe('30d');
    expect(requestsWindowOf('90d')).toBe('90d');
    expect(requestsWindowOf('2y')).toBe('all');
  });
});
