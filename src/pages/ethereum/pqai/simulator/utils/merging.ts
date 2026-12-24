import { draw, hash } from './random';

/** Length of the stretches the past is cut into */
export const STRETCH_DAYS = 28;
/** Share of its stake a staker has to merge, or its organisation's other stakers do, to count as doing so */
const STARTED = 0.02;
/** Stakers in one position over a stretch, below which every stretch's are drawn from */
const ENOUGH = 3;

/**
 * Where a staker is in merging its 32 ETH validators: at it over the last stretch, stopped after having started, not
 * started while others in its organisation are at it, or not started at all
 */
export const POSITIONS = ['merging', 'paused', 'near', 'untouched'] as const;
export type Position = (typeof POSITIONS)[number];

/** How many stakers merged nothing over a stretch, and the share of what they had left that each of the others merged */
type Outcomes = readonly number[];

/** What stakers did over past stretches, by the position each was in when it began */
export type MergeHistory = ReadonlyArray<Record<Position, Outcomes>>;

/** An organisation's validators at one operator organisation, which merge as one before the fork */
export interface Staker {
  organisation: string;
  operatorOrganisation: string;
  /** ETH in small validators that others at their address can merge with */
  smallEth: number;
  /** ETH merged over the last stretch, and since merging became possible */
  recentEth: number;
  mergedEth: number;
}

function positionOf(recentShare: number, mergedShare: number, othersShare: number): Position {
  if (recentShare >= STARTED) return 'merging';
  if (mergedShare >= STARTED) return 'paused';
  return othersShare >= STARTED ? 'near' : 'untouched';
}

const share = (part: number, rest: number): number => (part > 0 ? part / (part + rest) : 0);

/** What each staker has left small, merged over the stretch before and merged in all, and which organisation it is of */
interface Standing {
  small: Float64Array;
  recent: Float64Array;
  merged: Float64Array;
  organisation: Uint32Array;
}

function standingOf(stakers: readonly Staker[]): Standing {
  const organisations = new Map<string, number>();
  return {
    small: Float64Array.from(stakers, s => s.smallEth),
    recent: Float64Array.from(stakers, s => s.recentEth),
    merged: Float64Array.from(stakers, s => s.mergedEth),
    organisation: Uint32Array.from(stakers, s => {
      const known = organisations.get(s.organisation) ?? organisations.size;
      organisations.set(s.organisation, known);
      return known;
    }),
  };
}

function positionsAt({ small, recent, merged, organisation }: Standing): Position[] {
  const [allSmall, allRecent] = [new Float64Array(small.length), new Float64Array(small.length)];
  organisation.forEach((o, i) => {
    allSmall[o] = (allSmall[o] ?? 0) + (small[i] ?? 0);
    allRecent[o] = (allRecent[o] ?? 0) + (recent[i] ?? 0);
  });
  return Array.from(organisation, (o, i) => {
    const [left, lately] = [small[i] ?? 0, recent[i] ?? 0];
    return positionOf(
      share(lately, left),
      share(merged[i] ?? 0, left),
      share((allRecent[o] ?? 0) - lately, (allSmall[o] ?? 0) - left)
    );
  });
}

/** The position each of `stakers` is in, where `recentEth` is what each merged over the stretch before */
export const positions = (stakers: readonly Staker[]): Position[] => positionsAt(standingOf(stakers));

/** One of `outcomes`, for a `number` from 0 to 1 */
function pick(outcomes: Outcomes, number: number): number {
  const idle = outcomes[0] ?? 0;
  const at = Math.floor(number * (idle + outcomes.length - 1)) - idle;
  return at < 0 ? 0 : (outcomes[at + 1] ?? 0);
}

/** Every stretch's outcomes for a position, as one */
const pooled = (history: MergeHistory, position: Position): Outcomes => [
  history.reduce((sum, stretch) => sum + (stretch[position][0] ?? 0), 0),
  ...history.flatMap(stretch => stretch[position].slice(1)),
];

const stretch = hash('stretch');

/**
 * The share of its small validators' ETH each of `stakers` merges within `days`, for any run. A run goes a stretch at a
 * time: it draws one from the past, gives each staker what one in its position did then, and moves everyone's position
 * along. Drawing the stretch once for everyone keeps quiet and busy times apart. A run can go faster or slower than that,
 * `speed` times as much as `days` allow.
 */
export function mergedByFork(
  stakers: readonly Staker[],
  history: MergeHistory,
  days: number,
  pace: number
): (run: number, set: number, speed?: number) => Float64Array {
  const start = standingOf(stakers);
  const all = Object.fromEntries(POSITIONS.map(p => [p, pooled(history, p)])) as Record<Position, Outcomes>;
  const seeds = stakers.map(s => hash(`${s.organisation}\n${s.operatorOrganisation}`));
  return (run, set, speed = 1) => {
    const stretches = history.length === 0 || pace <= 0 ? 0 : (days * speed) / STRETCH_DAYS;
    const now = { ...start, small: start.small.slice(), recent: start.recent.slice(), merged: start.merged.slice() };
    for (let step = 0; step < stretches; step++) {
      const part = Math.min(1, stretches - step);
      const past = history[Math.floor(draw(stretch + step, run, set) * history.length)];
      positionsAt(now).forEach((position, i) => {
        const outcomes = past?.[position] ?? [];
        const drawn = pick(
          (outcomes[0] ?? 0) + outcomes.length - 1 >= ENOUGH ? outcomes : all[position],
          draw(Math.imul((seeds[i] ?? 0) + step, 0x9e3779b1), run, set)
        );
        const moving = (now.small[i] ?? 0) * Math.min(1, drawn * pace * part);
        now.small[i] = (now.small[i] ?? 0) - moving;
        now.recent[i] = moving;
        now.merged[i] = (now.merged[i] ?? 0) + moving;
      });
    }
    return start.small.map((before, i) => (before > 0 ? 1 - (now.small[i] ?? 0) / before : 0));
  };
}
