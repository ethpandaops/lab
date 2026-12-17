import type { DimValidatorLabel } from '@/api/types.gen';

/** A label's display name, or its id when it has none */
export function labelName(labels: ReadonlyMap<string, DimValidatorLabel>, id: string): string {
  return labels.get(id)?.display_name || id;
}

const loadedNames = new Map<string, string>();

/** An entity page's name for its title and breadcrumb: the display name once the page has loaded it, else the id */
export function entityPageName(entity: string): string {
  return loadedNames.get(entity) ?? entity;
}

/** Records a loaded display name; true when it changes what `entityPageName` returns */
export function setEntityPageName(entity: string, displayName: string): boolean {
  if (loadedNames.get(entity) === displayName) return false;
  loadedNames.set(entity, displayName);
  return true;
}
