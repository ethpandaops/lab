import { CORE_SIZES, MAX_EFFECTIVE_BALANCE_ETH, type CoreSize } from '@/pages/ethereum/pqai/orbit/constants';
import type { CredentialDay } from '@/pages/ethereum/validators/hooks/useCredentialHistory';
import { SPEC, specEth } from '@/utils/consensus-spec';

import { byCoreStake, crossings, isAggregate, type CoreDay, type CoreEntity } from './core';
import {
  forkRulesCore,
  type AddressGroup,
  type EntityTotal,
  type ForkRulesCore,
  type ForkRulesScenario,
} from './fork-rules';
import { projectFrom } from './pace';

const MERGED_MAX_ETH = specEth(SPEC.MAX_EFFECTIVE_BALANCE_IZAR);
const DAY_MS = 86_400_000;

/** Rule sets under discussion for the post-quantum fork, compared side by side */
const PROPOSALS = [
  {
    id: 'today',
    label: `No merging (${MAX_EFFECTIVE_BALANCE_ETH.toLocaleString('en-US')} ETH per validator)`,
    merge: 'none',
    maxBalanceEth: MAX_EFFECTIVE_BALANCE_ETH,
  },
  {
    id: 'top-three',
    label: `Three largest holders merge to ${MERGED_MAX_ETH.toLocaleString('en-US')} ETH`,
    merge: 'chosen',
    maxBalanceEth: MERGED_MAX_ETH,
  },
  {
    id: 'every',
    label: `Every holder merges to ${MERGED_MAX_ETH.toLocaleString('en-US')} ETH`,
    merge: 'all',
    maxBalanceEth: MERGED_MAX_ETH,
  },
] as const;
type Proposal = (typeof PROPOSALS)[number];

/** One proposal at one core size, as the core would be if PQ-Orbit forked with today's validators */
export interface ProposalRow {
  /** `${proposal}-${core size}`, the row's id in the URL */
  id: string;
  proposal: Proposal;
  coreSize: CoreSize;
  core: ForkRulesCore;
  /** Entities that merge their addresses under a proposal that names them */
  mergers: string[];
  /** Fewest named entities that pass ⅓, ½ and ⅔ of the core, or null when they all fall short */
  needed: Array<number | null>;
  /** The largest named holder and its share of the core */
  top: { entity: string | null; share: number };
  /** Whether the row is the core as recorded, not modelled: no merges, no exits, forking on the latest day */
  measured: boolean;
}

/** One core size on the pace window's first and last day, counted as the page counts holders */
export interface CoreSpan {
  start: CoreDay;
  today: CoreDay;
}

/** What the rows start from */
export interface ProposalBase {
  /** The spec's core on the latest day, whose holders' whole stake an exit or a merge counts from */
  today: CoreDay;
  /** Each core size on the pace window's first and last day; a size missing here is modelled from the address table */
  spans: Partial<Record<CoreSize, CoreSpan>>;
  /** Stake by withdrawal address on the latest day recorded */
  groups: AddressGroup[];
  /** Organisations in today's core, largest first */
  organisations: string[];
  /** Active validators, exiting ones included */
  validators: number;
  /** Stake by credential type over the pace window, for the pace 0x02 credentials spread at */
  credentials: CredentialDay[];
}

export const ROW_IDS = PROPOSALS.flatMap(p => CORE_SIZES.map(size => `${p.id}-${size}`));

/** The largest named holder of a core and its share */
function topHolder(core: { entities: CoreEntity[]; coreEth: number }): ProposalRow['top'] {
  const top = core.entities.filter(e => !isAggregate(e.entity)).sort(byCoreStake)[0];
  return { entity: top?.entity ?? null, share: top && core.coreEth > 0 ? top.coreEth / core.coreEth : 0 };
}

/** Whole days from `today` to the fork date, none when the date is not later */
export const daysUntil = (today: string, forkDate: string | null): number =>
  forkDate === null ? 0 : Math.max(0, Math.round((Date.parse(forkDate) - Date.parse(today)) / DAY_MS));

/**
 * 0x02 stake the pace over `history` adds in `days`: the 0x02 share of stake moves at its rate over the history,
 * capped at all stake, while total stake holds still. None when the share is falling.
 */
function compoundingAddedEth(history: CredentialDay[], days: number): number {
  const first = history[0];
  const last = history.at(-1);
  if (!first || !last || last.totalStakeEth <= 0 || first.totalStakeEth <= 0) return 0;
  const share = (d: CredentialDay): number => d.byType['0x02'].stakeEth / d.totalStakeEth;
  const span = (Date.parse(last.day) - Date.parse(first.day)) / DAY_MS;
  const perDay = span > 0 ? (share(last) - share(first)) / span : 0;
  const projected = Math.min(1, share(last) + perDay * days);
  return Math.max(0, (projected - share(last)) * last.totalStakeEth);
}

/**
 * Address groups after `addedEth` of stake moves onto 0x02 validators at addresses that have none, spread evenly:
 * each such group moves the same share of its stake, at most all of it, so the projection picks no holder. The moved
 * part becomes a group of its own that can merge.
 */
function withCompoundingTargets(groups: AddressGroup[], addedEth: number): AddressGroup[] {
  const without = groups.filter(g => g.compoundingValidators === 0);
  const withoutEth = without.reduce((sum, g) => sum + g.eth, 0);
  const share = withoutEth > 0 ? Math.min(1, addedEth / withoutEth) : 0;
  if (share <= 0) return groups;
  return groups.flatMap(g => {
    if (g.compoundingValidators > 0) return [g];
    const movedValidators = Math.min(g.validators, Math.round(g.validators * share));
    const keptEth = g.eth * (1 - share);
    const keptValidators = g.validators - movedValidators;
    const largeEth: number[] = [];
    let largeSum = 0;
    for (const eth of g.largeEth) {
      if (largeEth.length >= keptValidators || largeSum + eth > keptEth) break;
      largeEth.push(eth);
      largeSum += eth;
    }
    return [
      { ...g, eth: g.eth * share, validators: movedValidators, compoundingValidators: 1, largeEth: [] },
      ...(keptValidators > 0 && keptEth > 0 ? [{ ...g, eth: keptEth, validators: keptValidators, largeEth }] : []),
    ];
  });
}

const totalsOf = (today: CoreDay): EntityTotal[] =>
  today.entities.flatMap(e => (e.total ? [{ entity: e.entity, validators: e.total.validators }] : []));

/** A recorded core as the rows hold it */
const recorded = (today: CoreDay): ForkRulesCore => ({
  entities: today.entities,
  coreEth: today.coreEth,
});

/**
 * The core with no merges, `days` after the latest day: each holder keeps gaining or losing core validators at its
 * pace over the pace window. Exited holders' seats go to the next validators in line by the address table.
 */
function noMerges(base: ProposalBase, span: CoreSpan, scenario: ForkRulesScenario, days: number): ForkRulesCore {
  const { today } = span;
  const projected = days > 0 ? projectFrom(span.start, today, scenario.coreSize, days).entities : today.entities;

  const exits = new Set(scenario.exits);
  let entities = projected;
  if (exits.size > 0) {
    const totals = totalsOf(today);
    const withExits = forkRulesCore(base.groups, totals, base.validators, scenario);
    const without = new Map(
      forkRulesCore(base.groups, totals, base.validators, { ...scenario, exits: [] }).entities.map(e => [e.entity, e])
    );
    const freed = projected.filter(e => exits.has(e.entity)).reduce((sum, e) => sum + e.seats, 0);
    const fill = withExits.entities.flatMap(e => {
      const seats = e.seats - (without.get(e.entity)?.seats ?? 0);
      return seats > 0 ? [{ entity: e.entity, seats, coreEth: e.coreEth - (without.get(e.entity)?.coreEth ?? 0) }] : [];
    });
    const filled = fill.reduce((sum, f) => sum + f.seats, 0);
    const scale = filled > 0 ? freed / filled : 0;
    const byEntity = new Map(projected.filter(e => !exits.has(e.entity)).map(e => [e.entity, { ...e }]));
    for (const f of scale > 0 ? fill : []) {
      const row = byEntity.get(f.entity) ?? { entity: f.entity, seats: 0, coreEth: 0, total: null };
      row.seats += f.seats * scale;
      row.coreEth += f.coreEth * scale;
      byEntity.set(f.entity, row);
    }
    entities = [...byEntity.values()].sort(byCoreStake);
  }

  return {
    entities,
    coreEth: entities.reduce((sum, e) => sum + e.coreEth, 0),
  };
}

/**
 * Every proposal at every core size if PQ-Orbit forked `days` after the latest day. With no merges and no exits,
 * forking on the latest day gives each size's core as recorded, and a later day moves each holder's core validators
 * at its pace over the pace window. A merge decides who holds the core; the pace only adds 0x02 validators for stake to
 * merge into. The largest three are the three of `organisations`, largest first, that are not exited, since whoever
 * owns an address decides whether it merges; `exits` leave before the fork under every proposal.
 */
export function proposalRows(base: ProposalBase, exits: string[], days: number): ProposalRow[] {
  const largestThree = base.organisations.filter(o => !exits.includes(o)).slice(0, 3);
  const totals = totalsOf(base.today);
  const targets = days > 0 ? withCompoundingTargets(base.groups, compoundingAddedEth(base.credentials, days)) : null;
  return PROPOSALS.flatMap(proposal =>
    CORE_SIZES.map(coreSize => {
      const scenario: ForkRulesScenario = {
        coreSize,
        maxBalanceEth: proposal.maxBalanceEth,
        merge: proposal.merge,
        mergers: proposal.merge === 'chosen' ? largestThree : [],
        exits,
      };
      const span = base.spans[coreSize];
      const core =
        proposal.merge === 'none' && span
          ? days === 0 && exits.length === 0
            ? recorded(span.today)
            : noMerges(base, span, scenario, days)
          : forkRulesCore(targets ?? base.groups, totals, base.validators, scenario);
      return {
        id: `${proposal.id}-${coreSize}`,
        proposal,
        coreSize,
        core,
        mergers: scenario.mergers,
        needed: crossings(core.entities, core.coreEth).map(c => c.entities?.length ?? null),
        top: topHolder(core),
        measured: proposal.merge === 'none' && !!span && days === 0 && exits.length === 0,
      };
    })
  );
}
