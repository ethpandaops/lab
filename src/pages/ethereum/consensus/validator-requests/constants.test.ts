import { describe, expect, it } from 'vitest';

import { validatorRequestsSearchSchema, requestTypeOf } from './constants';

describe('validatorRequestsSearchSchema', () => {
  it('reads the short type values and the table names older links used', () => {
    const typeOf = (type: unknown): string => requestTypeOf(validatorRequestsSearchSchema.parse({ type }).type);
    expect(typeOf('partial')).toBe('withdrawal_request');
    expect(typeOf('withdrawal_request')).toBe('withdrawal_request');
    expect(typeOf('switch_to_compounding')).toBe('switch_to_compounding');
    expect(typeOf('consolidation')).toBe('consolidation');
    expect(typeOf('deposit')).toBe('deposit');
    expect(typeOf(undefined)).toBe('exit_request');
    expect(typeOf('nonsense')).toBe('exit_request');
  });
});
