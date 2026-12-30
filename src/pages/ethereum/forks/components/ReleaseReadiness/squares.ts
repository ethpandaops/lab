import { totalCount } from '@/pages/ethereum/forks/utils/required-releases';
import type { GroupedBy, StakeCell, StakeGroup } from '@/pages/ethereum/forks/utils/stake-groups';
import { STATES } from './states';

/** Height of the two lines above a group's squares */
export const LABEL_HEIGHT = 44;
/** Room a group takes for its words when it has no squares */
const NOTE_HEIGHT = 20;
const GAP_X = 16;
const GAP_Y = 12;
/** Squares in a column, from the flattest layout tried to the tallest */
const MIN_ROWS = 8;
const MAX_ROWS = 20;
const LABEL_WIDTH: Record<GroupedBy, number> = { client: 142, operator: 98 };

/** Where a group sits: its label's top left corner, and its squares under it */
interface Place {
  x: number;
  y: number;
  width: number;
  /** Height of the squares, or of the words in their place */
  height: number;
  /** Squares in a column */
  rows: number;
}

export interface SquaresLayout {
  /** By the group's place in the list */
  places: Place[];
  height: number;
}

function layoutWith(maxRows: number, groups: StakeGroup[], width: number, pitch: number, label: number): SquaresLayout {
  const places: Place[] = [];
  let [x, y, tallest] = [0, 0, 0];
  for (const { counts } of groups) {
    const count = totalCount(counts);
    const columns = Math.max(1, Math.min(Math.floor(width / pitch), Math.ceil(count / maxRows)));
    const rows = Math.ceil(count / columns);
    const own = Math.max(columns * pitch, label);
    if (x > 0 && x + own > width) {
      x = 0;
      y += tallest + GAP_Y;
      tallest = 0;
    }
    const height = count > 0 ? rows * pitch : NOTE_HEIGHT;
    places.push({ x, y, width: own, height, rows });
    tallest = Math.max(tallest, LABEL_HEIGHT + height);
    x += own + GAP_X;
  }
  return { places, height: y + tallest };
}

/** Groups set side by side like words in a paragraph, with the column height that makes them take the least room */
export function layoutSquares(groups: StakeGroup[], by: GroupedBy, width: number, pitch: number): SquaresLayout {
  return Array.from({ length: MAX_ROWS - MIN_ROWS + 1 }, (_, i) =>
    layoutWith(MIN_ROWS + i, groups, width, pitch, LABEL_WIDTH[by])
  ).reduce((best, next) => (next.height < best.height ? next : best));
}

/** Each block's x, y and opacity in turn, in the order of `blocks` */
export function placeSquares(
  blocks: readonly StakeCell[],
  groups: StakeGroup[],
  { places }: SquaresLayout,
  by: GroupedBy,
  pitch: number
): Float32Array {
  const spots = new Float32Array(blocks.length * 3);
  const other: GroupedBy = by === 'client' ? 'operator' : 'client';
  const indexOf = new Map(groups.map(({ id }, index) => [id, index]));
  const members = groups.map((): number[] => []);
  blocks.forEach((block, i) => {
    const index = indexOf.get(block[by]) ?? indexOf.get(undefined);
    if (index !== undefined && groups[index]!.counts[block.state] > 0) members[index]!.push(i);
  });
  const rank = (i: number): number => STATES.findIndex(({ state }) => state === blocks[i]!.state);
  const name = (i: number): string => blocks[i]![other] ?? '';
  members.forEach((list, index) => {
    const { x, y, rows } = places[index]!;
    list.sort((a, b) => rank(a) - rank(b) || name(a).localeCompare(name(b)));
    list.forEach((i, slot) => {
      spots.set([x + Math.floor(slot / rows) * pitch, y + LABEL_HEIGHT + (slot % rows) * pitch, 1], i * 3);
    });
  });
  return spots;
}
