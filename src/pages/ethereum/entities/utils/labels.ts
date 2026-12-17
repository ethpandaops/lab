import type { DimValidatorLabel } from '@/api/types.gen';

/** A label's display name, or its id when it has none */
export function labelName(labels: ReadonlyMap<string, DimValidatorLabel>, id: string): string {
  return labels.get(id)?.display_name || id;
}
