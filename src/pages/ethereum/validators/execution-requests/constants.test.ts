import { describe, expect, it } from 'vitest';

import { executionRequestsSearchSchema, requestTypeOf } from './constants';

describe('executionRequestsSearchSchema', () => {
  it('reads the short type values and the table names older links used', () => {
    const typeOf = (type: unknown): string => requestTypeOf(executionRequestsSearchSchema.parse({ type }).type);
    expect(typeOf('partial')).toBe('withdrawal_request');
    expect(typeOf('withdrawal_request')).toBe('withdrawal_request');
    expect(typeOf('switch_to_compounding')).toBe('switch_to_compounding');
    expect(typeOf('consolidation')).toBe('consolidation');
    expect(typeOf(undefined)).toBe('exit_request');
    expect(typeOf('nonsense')).toBe('exit_request');
  });
});
