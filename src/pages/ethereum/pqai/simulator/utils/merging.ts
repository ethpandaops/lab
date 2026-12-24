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

/** The position each of `stakers` is in, where `recentEth` is what each merged over the stretch before */
export function positions(stakers: readonly Staker[]): Position[] {
  const organisations = new Map<string, { recent: number; small: number }>();
  for (const s of stakers) {
    const total = organisations.get(s.organisation) ?? { recent: 0, small: 0 };
    organisations.set(s.organisation, { recent: total.recent + s.recentEth, small: total.small + s.smallEth });
  }
  return stakers.map(s => {
    const all = organisations.get(s.organisation) ?? { recent: 0, small: 0 };
    return positionOf(
      share(s.recentEth, s.smallEth),
      share(s.mergedEth, s.smallEth),
      share(all.recent - s.recentEth, all.small - s.smallEth)
    );
  });
}

/** One of `outcomes`, for a `number` from 0 to 1 */
function pick(outcomes: Outcomes, number: number): number {
  const [idle = 0, ...active] = outcomes;
  return active[Math.floor(number * (idle + active.length)) - idle] ?? 0;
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
 * along. Drawing the stretch once for everyone keeps quiet and busy times apart.
 */
export function mergedByFork(
  stakers: readonly Staker[],
  history: MergeHistory,
  days: number,
  pace: number
): (run: number, set: number) => Float64Array {
  const first = positions(stakers);
  const all = Object.fromEntries(POSITIONS.map(p => [p, pooled(history, p)])) as Record<Position, Outcomes>;
  const seeds = stakers.map(s => hash(`${s.organisation}\n${s.operatorOrganisation}`));
  const count = Math.ceil(days / STRETCH_DAYS);
  return (run, set) => {
    const merged = new Float64Array(stakers.length);
    if (history.length === 0 || pace <= 0) return merged;
    let at = first;
    let now = stakers;
    for (let step = 0; step < count; step++) {
      const part = Math.min(1, days / STRETCH_DAYS - step);
      const past = history[Math.floor(draw(stretch + step, run, set) * history.length)];
      now = now.map((s, i) => {
        const position = at[i] ?? 'untouched';
        const outcomes = past?.[position] ?? [];
        const drawn = pick(
          (outcomes[0] ?? 0) + outcomes.length - 1 >= ENOUGH ? outcomes : all[position],
          draw(Math.imul((seeds[i] ?? 0) + step, 0x9e3779b1), run, set)
        );
        const moving = s.smallEth * Math.min(1, drawn * pace * part);
        return { ...s, smallEth: s.smallEth - moving, recentEth: moving, mergedEth: s.mergedEth + moving };
      });
      at = positions(now);
    }
    now.forEach((s, i) => {
      const before = stakers[i]?.smallEth ?? 0;
      merged[i] = before > 0 ? 1 - s.smallEth / before : 0;
    });
    return merged;
  };
}
