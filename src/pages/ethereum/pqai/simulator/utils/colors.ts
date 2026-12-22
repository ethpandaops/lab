import type { CountRole, CountView } from '@/pages/ethereum/pqai/orbit/constants';
import { entityColors, extendColors } from '@/pages/ethereum/pqai/orbit/utils/chart';
import { holderOf, isAggregate, type CoreDay } from '@/pages/ethereum/pqai/orbit/utils/core';

import type { SimulationInput } from './simulation';

/** Holders of today's core that always have a colour, largest first */
const FROM_CORE = 6;
/** Holders with a colour of their own. Operators need more, since merges bring more of them into the core */
const CHARTED: Record<CountRole, number> = { organisation: 10, operator_organisation: 15 };

/**
 * The holders drawn in a colour of their own and those colours: the largest in today's core, in the colours Orbit gives
 * them, then the ones with most stake. They come from the snapshot and not from a result, so a holder keeps its colour
 * whatever the scenario.
 */
export function chartedHolders(
  core: CoreDay,
  input: SimulationInput,
  view: CountView,
  palette: readonly string[]
): { ids: string[]; colors: string[] } {
  const inCore = entityColors([core], palette);
  const largest = [...inCore.keys()].slice(0, FROM_CORE);
  const stake = new Map<string, number>();
  for (const group of input.groups) {
    const id = holderOf({ organisation: group.organisation, operator_organisation: group.operatorOrganisation }, view);
    const eth = group.largeEth.reduce((sum, own) => sum + own, group.smallEth + group.arrivingEth);
    if (!isAggregate(id)) stake.set(id, (stake.get(id) ?? 0) + eth);
  }
  const others = [...stake]
    .filter(([id]) => !largest.includes(id))
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, CHARTED[view.by] - largest.length)
    .map(([id]) => id);
  const ids = [...largest, ...others];
  const colors = extendColors(inCore, ids, palette, []);
  return { ids, colors: ids.map(id => colors.get(id) ?? '') };
}
