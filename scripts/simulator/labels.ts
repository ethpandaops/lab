import type { DimValidatorLabel } from '../../src/api/types.gen.ts';
import type { LabelKinds } from '../../src/pages/ethereum/pqai/simulator/utils/owners.ts';
import { rows } from './api.ts';

/** What kind of company or product each label is, which says who stakes for clients */
export async function labelKinds(): Promise<LabelKinds> {
  const labels = await rows<DimValidatorLabel>('dim_validator_label', { role_in_values: 'organisation,allocator' });
  const of = (role: string): Map<string, DimValidatorLabel> =>
    new Map(labels.filter(l => l.role === role).map(l => [l.label ?? '', l]));
  return { organisation: of('organisation'), allocator: of('allocator') };
}
