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
const POSITIONS = ['merging', 'paused', 'near', 'untouched'] as const;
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

const started = (part: number, rest: number): boolean => part > 0 && part / (part + rest) >= STARTED;

/** Writes the position each staker is in to `into`, as its place in `POSITIONS`, with room in `sums` for two totals each */
function place({ small, recent, merged, organisation }: Standing, into: Uint8Array, sums: Float64Array): void {
  const count = small.length;
  sums.fill(0);
  for (let i = 0; i < count; i++) {
    const o = organisation[i] ?? 0;
    sums[o] = (sums[o] ?? 0) + (small[i] ?? 0);
    sums[count + o] = (sums[count + o] ?? 0) + (recent[i] ?? 0);
  }
  for (let i = 0; i < count; i++) {
    const [left, lately, o] = [small[i] ?? 0, recent[i] ?? 0, organisation[i] ?? 0];
    if (started(lately, left)) into[i] = 0;
    else if (started(merged[i] ?? 0, left)) into[i] = 1;
    else into[i] = started((sums[count + o] ?? 0) - lately, (sums[o] ?? 0) - left) ? 2 : 3;
  }
}

/** The position each of `stakers` is in, where `recentEth` is what each merged over the stretch before */
export function positions(stakers: readonly Staker[]): Position[] {
  const places = new Uint8Array(stakers.length);
  place(standingOf(stakers), places, new Float64Array(2 * stakers.length));
  return Array.from(places, at => POSITIONS[at] ?? 'untouched');
}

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
  const all = POSITIONS.map(p => pooled(history, p));
  const past = history.map(stretch =>
    POSITIONS.map((p, at) => ((stretch[p][0] ?? 0) + stretch[p].length - 1 >= ENOUGH ? stretch[p] : (all[at] ?? [])))
  );
  const seeds = Int32Array.from(stakers, s => hash(`${s.organisation}\n${s.operatorOrganisation}`));
  const [small, recent, merged] = [start.small.slice(), start.recent.slice(), start.merged.slice()];
  const now = { ...start, small, recent, merged };
  const places = new Uint8Array(stakers.length);
  const sums = new Float64Array(2 * stakers.length);
  return (run, set, speed = 1) => {
    const stretches = history.length === 0 || pace <= 0 ? 0 : (days * speed) / STRETCH_DAYS;
    small.set(start.small);
    recent.set(start.recent);
    merged.set(start.merged);
    for (let step = 0; step < stretches; step++) {
      const part = Math.min(1, stretches - step);
      const drawn = past[Math.floor(draw(stretch + step, run, set) * history.length)] ?? [];
      place(now, places, sums);
      for (let i = 0; i < places.length; i++) {
        const share = pick(drawn[places[i] ?? 0] ?? [], draw(Math.imul((seeds[i] ?? 0) + step, 0x9e3779b1), run, set));
        const left = small[i] ?? 0;
        const moving = left * Math.min(1, share * pace * part);
        small[i] = left - moving;
        recent[i] = moving;
        merged[i] = (merged[i] ?? 0) + moving;
      }
    }
    return start.small.map((before, i) => (before > 0 ? 1 - (small[i] ?? 0) / before : 0));
  };
}
